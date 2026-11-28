import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Check, Edit3, Plus, RotateCw, Trash2 } from 'lucide-react'
import type { Tables } from '../../lib/database.types'
import { adminNl } from '../../i18n/nl'
import { getSupabaseClient } from '../../lib/supabase'
import { slugify } from '../utils'
import { MediaAssetField } from '../MediaAssetField'

type LocationRow = Tables<'museum_locations'>
type LocationVersion = Tables<'location_versions'>
type LocationTranslation = Tables<'location_version_translations'>
type LocationEntry = LocationRow & { versions: (LocationVersion & { translation?: LocationTranslation })[] }

type DraftForm = {
  locationId?: string
  versionId?: string
  locationKey: string
  name: string
  description: string
  historicalBackground: string
  imageMediaId: string | null
}

const emptyForm: DraftForm = { locationKey: '', name: '', description: '', historicalBackground: '', imageMediaId: null }

export function LocationsPage() {
  const [items, setItems] = useState<LocationEntry[]>([])
  const [form, setForm] = useState<DraftForm | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  async function load() {
    setLoading(true)
    const client = getSupabaseClient()
    const [locationsResult, versionsResult] = await Promise.all([
      client.from('museum_locations').select('*').order('created_at', { ascending: false }),
      client.from('location_versions').select('*').order('version_number', { ascending: false }),
    ])
    if (locationsResult.error || versionsResult.error) {
      setError(adminNl.loadError)
      setLoading(false)
      return
    }
    const versions = versionsResult.data ?? []
    const ids = versions.map((version) => version.id)
    const translationsResult = ids.length
      ? await client.from('location_version_translations').select('*').eq('language_code', 'nl').in('location_version_id', ids)
      : { data: [], error: null }
    if (translationsResult.error) {
      setError(adminNl.loadError)
      setLoading(false)
      return
    }
    const translationByVersion = new Map((translationsResult.data ?? []).map((translation) => [translation.location_version_id, translation]))
    const versionsByLocation = new Map<string, LocationEntry['versions']>()
    for (const version of versions) {
      const group = versionsByLocation.get(version.location_id) ?? []
      group.push({ ...version, translation: translationByVersion.get(version.id) })
      versionsByLocation.set(version.location_id, group)
    }
    setItems((locationsResult.data ?? []).map((location) => ({ ...location, versions: versionsByLocation.get(location.id) ?? [] })))
    setLoading(false)
  }

  useEffect(() => { void load() }, [])

  function updateForm<K extends keyof DraftForm>(key: K, value: DraftForm[K]) {
    setForm((current) => current ? { ...current, [key]: value } : current)
  }

  async function openVersion(item: LocationEntry, version: LocationVersion & { translation?: LocationTranslation }) {
    const translation = version.translation
    setForm({
      locationId: item.id, versionId: version.id, locationKey: item.location_key,
      name: translation?.name ?? '', description: translation?.description ?? '',
      historicalBackground: translation?.historical_background ?? '',
      imageMediaId: version.image_media_id,
    })
    setError('')
  }

  async function createVersion(item: LocationEntry, version: LocationVersion) {
    setError('')
    const { data, error: requestError } = await getSupabaseClient().rpc('duplicate_location_version', { _location_version_id: version.id })
    if (requestError || !data) { setError(requestError?.message ?? adminNl.saveError); return }
    const { data: copy } = await getSupabaseClient().from('location_version_translations').select('*').eq('location_version_id', version.id).eq('language_code', 'nl').maybeSingle()
    setForm({
      locationId: item.id, versionId: data, locationKey: item.location_key,
      name: copy?.name ?? '', description: copy?.description ?? '',
      historicalBackground: copy?.historical_background ?? '',
      imageMediaId: version.image_media_id,
    })
    setNotice(adminNl.locationVersionCopied)
    await load()
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!form) return
    setSaving(true)
    setError('')
    setNotice('')
    const client = getSupabaseClient()
    try {
      if (form.versionId) {
        const { error: translationError } = await client.from('location_version_translations').upsert({
          location_version_id: form.versionId, language_code: 'nl', name: form.name.trim(),
          description: form.description.trim(), historical_background: form.historicalBackground.trim(),
        }, { onConflict: 'location_version_id,language_code' })
        if (translationError) throw translationError
        const { error: imageError } = await client.from('location_versions').update({ image_media_id: form.imageMediaId }).eq('id', form.versionId)
        if (imageError) throw imageError
      } else {
        const { data: userData } = await client.auth.getUser()
        const { data: location, error: locationError } = await client.from('museum_locations').insert({
          location_key: form.locationKey || slugify(form.name), created_by: userData.user?.id,
        }).select('id').single()
        if (locationError) throw locationError
        const { data: version, error: versionError } = await client.from('location_versions').insert({
          location_id: location.id, version_number: 1, created_by: userData.user?.id, image_media_id: form.imageMediaId,
        }).select('id').single()
        if (versionError) {
          await client.from('museum_locations').delete().eq('id', location.id)
          throw versionError
        }
        const { error: translationError } = await client.from('location_version_translations').insert({
          location_version_id: version.id, language_code: 'nl', name: form.name.trim(),
          description: form.description.trim(), historical_background: form.historicalBackground.trim(),
        })
        if (translationError) {
          await client.from('museum_locations').delete().eq('id', location.id)
          throw translationError
        }
      }
      setNotice(adminNl.locationSaved)
      setForm(null)
      await load()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : adminNl.saveError)
    } finally {
      setSaving(false)
    }
  }

  async function publish(version: LocationVersion) {
    setError('')
    const { error: publishError } = await getSupabaseClient().from('location_versions').update({
      status: 'published', published_at: new Date().toISOString(),
    }).eq('id', version.id)
    if (publishError) setError(publishError.message)
    else { setNotice(adminNl.locationPublished); await load() }
  }

  async function removeLocation(item: LocationEntry) {
    if (!window.confirm(adminNl.confirmDeleteLocation)) return
    setError('')
    const client = getSupabaseClient()
    const versions = item.versions.map((version) => version.id)
    if (versions.length) {
      const { count, error: linksError } = await client.from('quest_version_locations')
        .select('id', { count: 'exact', head: true }).in('location_version_id', versions)
      if (linksError) { setError(adminNl.saveError); return }
      if ((count ?? 0) > 0) { setError(adminNl.locationInUse); return }
    }
    const { error: deleteError } = await client.from('museum_locations').delete().eq('id', item.id)
    if (deleteError) setError(deleteError.message)
    else { setNotice(adminNl.locationDeleted); await load() }
  }

  return (
    <section className="admin-page-content">
      <div className="page-heading">
        <div><p className="eyebrow">Museum de Locht</p><h1>{adminNl.locations}</h1></div>
        <button className="button button-primary" onClick={() => { setForm({ ...emptyForm }); setNotice(''); setError('') }}>
          <Plus size={17} aria-hidden="true" />{adminNl.newLocation}
        </button>
      </div>
      {error && <p className="notice notice-error" role="alert">{error}</p>}
      {notice && <p className="notice notice-success" role="status">{notice}</p>}
      {form && (
        <form className="admin-panel admin-form-grid" onSubmit={save}>
          <div className="panel-heading"><h2>{form.versionId ? adminNl.editDraft : adminNl.createLocation}</h2></div>
          {!form.locationId && <>
            <label>{adminNl.locationKey}<input required pattern="[a-z0-9][a-z0-9-]{1,63}" value={form.locationKey} onChange={(e) => updateForm('locationKey', e.target.value)} placeholder={slugify(form.name)} /></label>
          </>}
          <label>{adminNl.locationName}<input required maxLength={160} value={form.name} onChange={(e) => updateForm('name', e.target.value)} /></label>
          <label>{adminNl.description}<textarea rows={3} value={form.description} onChange={(e) => updateForm('description', e.target.value)} /></label>
          <label>{adminNl.historicalBackground}<textarea rows={4} value={form.historicalBackground} onChange={(e) => updateForm('historicalBackground', e.target.value)} /></label>
          <MediaAssetField kind="image" label={adminNl.locationImage} mediaId={form.imageMediaId} onChange={(imageMediaId) => updateForm('imageMediaId', imageMediaId)} />
          <div className="form-actions">
            <button className="button button-primary" disabled={saving}>{saving ? adminNl.saving : adminNl.saveDraft}</button>
            <button type="button" className="button button-quiet" onClick={() => setForm(null)}>{adminNl.cancel}</button>
          </div>
        </form>
      )}
      <div className="admin-panel">
        {loading ? <p>{adminNl.loading}</p> : items.length === 0 ? <p className="empty-state">{adminNl.noLocations}</p> : (
          <div className="content-list">
            {items.map((item) => (
              <article className="content-list-item" key={item.id}>
                <div className="content-list-title"><div><h2>{item.versions[0]?.translation?.name ?? item.location_key}</h2><code>{item.location_key}</code></div><button className="icon-button danger" title={adminNl.deleteLocation} onClick={() => void removeLocation(item)}><Trash2 size={16} /></button></div>
                <div className="version-list">
                  {item.versions.map((version) => (
                    <div className="version-row" key={version.id}>
                      <span><span className={`status-dot status-${version.status}`} />{adminNl.version} {version.version_number} · {statusText(version.status)}</span>
                      <div className="row-actions">
                        {version.status === 'draft' && <>
                          <button className="icon-button" title={adminNl.editDraft} onClick={() => void openVersion(item, version)}><Edit3 size={16} /></button>
                          <button className="button button-small button-secondary" onClick={() => void publish(version)}><Check size={15} />{adminNl.publish}</button>
                        </>}
                        {version.status === 'published' && <button className="button button-small button-secondary" onClick={() => void createVersion(item, version)}><RotateCw size={15} />{adminNl.newLocationVersion}</button>}
                      </div>
                    </div>
                  ))}
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  )
}

function statusText(status: string) {
  if (status === 'published') return adminNl.published
  if (status === 'archived') return adminNl.archived
  return adminNl.draft
}
