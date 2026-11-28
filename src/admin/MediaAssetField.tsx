import { useEffect, useState } from 'react'
import { FileAudio2, ImagePlus, Trash2, Upload } from 'lucide-react'
import { getSupabaseClient } from '../lib/supabase'
import { adminNl } from '../i18n/nl'

type MediaKind = 'image' | 'audio'

const fileRules: Record<MediaKind, { accept: string; types: string[]; maxBytes: number; extensions: Record<string, string> }> = {
  image: { accept: 'image/jpeg,image/png,image/webp', types: ['image/jpeg', 'image/png', 'image/webp'], maxBytes: 10 * 1024 * 1024, extensions: { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' } },
  audio: { accept: 'audio/mpeg,audio/mp4,audio/ogg,audio/wav,audio/webm', types: ['audio/mpeg', 'audio/mp4', 'audio/ogg', 'audio/wav', 'audio/webm'], maxBytes: 25 * 1024 * 1024, extensions: { 'audio/mpeg': 'mp3', 'audio/mp4': 'm4a', 'audio/ogg': 'ogg', 'audio/wav': 'wav', 'audio/webm': 'webm' } },
}

export function MediaAssetField({ kind, mediaId, label, onChange }: { kind: MediaKind; mediaId: string | null; label: string; onChange: (id: string | null) => void }) {
  const [previewUrl, setPreviewUrl] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    setPreviewUrl('')
    if (!mediaId) return () => { active = false }
    void (async () => {
      const client = getSupabaseClient()
      const { data: media, error: mediaError } = await client.from('media_assets').select('storage_bucket,storage_path,mime_type').eq('id', mediaId).eq('media_type', kind).maybeSingle()
      if (mediaError || !media) { if (active) setError(adminNl.mediaPreviewError); return }
      const { data, error: signedError } = await client.storage.from(media.storage_bucket!).createSignedUrl(media.storage_path!, 3600)
      if (active) {
        if (signedError) setError(adminNl.mediaPreviewError)
        else setPreviewUrl(data.signedUrl)
      }
    })()
    return () => { active = false }
  }, [kind, mediaId])

  async function upload(file: File | undefined) {
    if (!file) return
    const rules = fileRules[kind]
    if (!rules.types.includes(file.type) || file.size > rules.maxBytes) {
      setError(kind === 'image' ? adminNl.imageFileError : adminNl.audioFileError)
      return
    }
    setBusy(true); setError('')
    const client = getSupabaseClient()
    const path = `${crypto.randomUUID()}.${rules.extensions[file.type]}`
    const { error: uploadError } = await client.storage.from('museum-media').upload(path, file, { contentType: file.type, upsert: false })
    if (uploadError) { setError(adminNl.mediaUploadError); setBusy(false); return }
    const { data: asset, error: insertError } = await client.from('media_assets').insert({
      media_type: kind, storage_bucket: 'museum-media', storage_path: path, mime_type: file.type, byte_size: file.size,
    }).select('id').single()
    if (insertError) {
      await client.storage.from('museum-media').remove([path])
      setError(adminNl.mediaUploadError)
    } else onChange(asset.id)
    setBusy(false)
  }

  return <div className="media-field">
    <span className="media-field-label">{label}</span>
    <div className="media-field-preview">
      {previewUrl && kind === 'image' && <img src={previewUrl} alt="" />}
      {previewUrl && kind === 'audio' && <audio controls preload="none" src={previewUrl}>{adminNl.audioUnsupported}</audio>}
      {!previewUrl && <span className="media-empty-icon">{kind === 'image' ? <ImagePlus size={20} /> : <FileAudio2 size={20} />}{kind === 'image' ? adminNl.noImage : adminNl.noAudio}</span>}
      {mediaId && <button type="button" className="icon-button danger" aria-label={adminNl.removeMedia} onClick={() => { onChange(null); setError('') }}><Trash2 size={16} /></button>}
    </div>
    <label className="media-upload-button button button-secondary"><Upload size={15} />{busy ? adminNl.uploadingMedia : adminNl.chooseMedia}
      <input type="file" accept={fileRules[kind].accept} disabled={busy} onChange={(event) => { void upload(event.target.files?.[0]); event.currentTarget.value = '' }} />
    </label>
    <small>{kind === 'image' ? adminNl.imageFileHint : adminNl.audioFileHint}</small>
    {error && <span className="media-field-error" role="alert">{error}</span>}
  </div>
}
