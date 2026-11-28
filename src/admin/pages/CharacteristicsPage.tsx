import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Check, Plus } from 'lucide-react'
import type { Tables } from '../../lib/database.types'
import { adminNl } from '../../i18n/nl'
import { getSupabaseClient } from '../../lib/supabase'
import { slugify } from '../utils'

type Characteristic = Tables<'characteristics'> & { name: string; description: string }
type Editor = { id?: string; key: string; name: string; description: string; order: string; active: boolean }

export function CharacteristicsPage() {
  const [items, setItems] = useState<Characteristic[]>([])
  const [editor, setEditor] = useState<Editor | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  async function load() {
    setLoading(true)
    const client = getSupabaseClient()
    const { data, error: rowsError } = await client.from('characteristics').select('*').order('display_order')
    if (rowsError) { setError(adminNl.loadError); setLoading(false); return }
    const rows = data ?? []
    const translations = rows.length
      ? await client.from('characteristic_translations').select('*').eq('language_code', 'nl').in('characteristic_id', rows.map((row) => row.id))
      : { data: [], error: null }
    if (translations.error) { setError(adminNl.loadError); setLoading(false); return }
    const byId = new Map((translations.data ?? []).map((row) => [row.characteristic_id, row]))
    setItems(rows.map((row) => ({ ...row, name: byId.get(row.id)?.name ?? row.characteristic_key, description: byId.get(row.id)?.description ?? '' })))
    setLoading(false)
  }
  useEffect(() => { void load() }, [])

  function edit(item?: Characteristic) {
    setEditor(item ? { id: item.id, key: item.characteristic_key, name: item.name, description: item.description, order: String(item.display_order), active: item.is_active }
      : { key: '', name: '', description: '', order: String(items.length + 1), active: true })
    setError('')
    setNotice('')
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!editor) return
    setSaving(true)
    setError('')
    const client = getSupabaseClient()
    try {
      let id = editor.id
      if (id) {
        const { error: updateError } = await client.from('characteristics').update({ is_active: editor.active, display_order: Number(editor.order) }).eq('id', id)
        if (updateError) throw updateError
      } else {
        const { data, error: insertError } = await client.from('characteristics').insert({ characteristic_key: editor.key || slugify(editor.name), display_order: Number(editor.order), is_active: editor.active }).select('id').single()
        if (insertError) throw insertError
        id = data.id
      }
      const { error: translationError } = await client.from('characteristic_translations').upsert({ characteristic_id: id!, language_code: 'nl', name: editor.name.trim(), description: editor.description.trim() }, { onConflict: 'characteristic_id,language_code' })
      if (translationError) throw translationError
      setEditor(null)
      setNotice(adminNl.characteristicSaved)
      await load()
    } catch (caught) { setError(caught instanceof Error ? caught.message : adminNl.saveError) }
    finally { setSaving(false) }
  }

  return <section className="admin-page-content">
    <div className="page-heading"><div><p className="eyebrow">Museum de Locht</p><h1>{adminNl.characteristics}</h1></div><button className="button button-primary" onClick={() => edit()}><Plus size={17} />{adminNl.newCharacteristic}</button></div>
    {error && <p className="notice notice-error" role="alert">{error}</p>}{notice && <p className="notice notice-success" role="status">{notice}</p>}
    {editor && <form className="admin-panel admin-form-grid" onSubmit={save}>
      <div className="panel-heading"><h2>{editor.id ? adminNl.editDraft : adminNl.newCharacteristic}</h2></div>
      {!editor.id && <label>{adminNl.characteristicKey}<input required pattern="[a-z0-9][a-z0-9-]{1,63}" value={editor.key} placeholder={slugify(editor.name)} onChange={(e) => setEditor({ ...editor, key: e.target.value })} /></label>}
      <label>{adminNl.characteristicName}<input required maxLength={100} value={editor.name} onChange={(e) => setEditor({ ...editor, name: e.target.value })} /></label>
      <label>{adminNl.characteristicDescription}<textarea rows={3} value={editor.description} onChange={(e) => setEditor({ ...editor, description: e.target.value })} /></label>
      <div className="form-two-column"><label>{adminNl.characteristicOrder}<input type="number" min="0" value={editor.order} onChange={(e) => setEditor({ ...editor, order: e.target.value })} /></label><label className="check-line"><input type="checkbox" checked={editor.active} onChange={(e) => setEditor({ ...editor, active: e.target.checked })} />{adminNl.active}</label></div>
      <div className="form-actions"><button className="button button-primary" disabled={saving}>{saving ? adminNl.saving : adminNl.saveDraft}</button><button type="button" className="button button-quiet" onClick={() => setEditor(null)}>{adminNl.cancel}</button></div>
    </form>}
    <div className="admin-panel">{loading ? <p>{adminNl.loading}</p> : items.length === 0 ? <p className="empty-state">{adminNl.noCharacteristics}</p> : <div className="content-list">{items.map((item) => <article className="content-list-item" key={item.id}>
      <div className="content-list-title"><div><h2>{item.name}</h2><code>{item.characteristic_key}</code><p className="muted-copy">{item.description}</p></div><div className="row-actions"><span className={`status-badge ${item.is_active ? 'status-published' : 'status-draft'}`}>{item.is_active ? adminNl.active : adminNl.inactive}</span><button className="button button-small button-secondary" onClick={() => edit(item)}><Check size={14} />{adminNl.editDraft}</button></div></div>
    </article>)}</div>}</div>
  </section>
}
