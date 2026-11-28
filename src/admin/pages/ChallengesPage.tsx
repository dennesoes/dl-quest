import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Check, Edit3, Plus, RotateCw, Trash2 } from 'lucide-react'
import type { Tables, Enums } from '../../lib/database.types'
import { adminNl } from '../../i18n/nl'
import { getSupabaseClient } from '../../lib/supabase'
import { slugify } from '../utils'
import { MediaAssetField } from '../MediaAssetField'

type Challenge = Tables<'challenges'>
type Version = Tables<'challenge_versions'>
type Translation = Tables<'challenge_translations'>
type Characteristic = Tables<'characteristics'> & { name: string }
type AnswerDraft = { label: string; feedback: string; isCorrect: boolean | null; points: number; scores: Record<string, number> }
type Editor = {
  challengeId?: string
  challengeVersionId?: string
  challengeKey: string
  type: Enums<'challenge_type'>
  question: string
  introduction: string
  explanation: string
  imageMediaId: string | null
  audioMediaId: string | null
  videoMediaId: string | null
  videoUrl: string
  answers: AnswerDraft[]
}
type ChallengeEntry = Challenge & { versions: (Version & { translation?: Translation })[] }

const emptyAnswer = (): AnswerDraft => ({ label: '', feedback: '', isCorrect: null, points: 0, scores: {} })

export function ChallengesPage() {
  const [items, setItems] = useState<ChallengeEntry[]>([])
  const [characteristics, setCharacteristics] = useState<Characteristic[]>([])
  const [editor, setEditor] = useState<Editor | null>(null)
  const [correctIndex, setCorrectIndex] = useState<number>(-1)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  async function load() {
    setLoading(true)
    const client = getSupabaseClient()
    const [challengesResult, versionsResult, characteristicsResult] = await Promise.all([
      client.from('challenges').select('*').order('created_at', { ascending: false }),
      client.from('challenge_versions').select('*').order('version_number', { ascending: false }),
      client.from('characteristics').select('id,characteristic_key,illustration_media_id,is_active,display_order,created_at,updated_at').eq('is_active', true).order('display_order'),
    ])
    if (challengesResult.error || versionsResult.error || characteristicsResult.error) {
      setError(adminNl.loadError)
      setLoading(false)
      return
    }
    const challengeVersions = versionsResult.data ?? []
    const versionIds = challengeVersions.map((version) => version.id)
    const [translationsResult, charTranslationsResult] = await Promise.all([
      versionIds.length
        ? client.from('challenge_translations').select('*').eq('language_code', 'nl').in('challenge_version_id', versionIds)
        : Promise.resolve({ data: [], error: null }),
      characteristicsResult.data?.length
        ? client.from('characteristic_translations').select('characteristic_id,name').eq('language_code', 'nl').in('characteristic_id', characteristicsResult.data.map((item) => item.id))
        : Promise.resolve({ data: [], error: null }),
    ])
    if (translationsResult.error || charTranslationsResult.error) {
      setError(adminNl.loadError)
      setLoading(false)
      return
    }
    const translationByVersion = new Map((translationsResult.data ?? []).map((translation) => [translation.challenge_version_id, translation]))
    const charName = new Map((charTranslationsResult.data ?? []).map((translation) => [translation.characteristic_id, translation.name]))
    const versionsByChallenge = new Map<string, ChallengeEntry['versions']>()
    for (const version of challengeVersions) {
      const group = versionsByChallenge.get(version.challenge_id) ?? []
      group.push({ ...version, translation: translationByVersion.get(version.id) })
      versionsByChallenge.set(version.challenge_id, group)
    }
    setItems((challengesResult.data ?? []).map((challenge) => ({ ...challenge, versions: versionsByChallenge.get(challenge.id) ?? [] })))
    setCharacteristics((characteristicsResult.data ?? []).map((item) => ({ ...item, name: charName.get(item.id) ?? item.characteristic_key })))
    setLoading(false)
  }

  useEffect(() => { void load() }, [])

  function startNew() {
    const type: Enums<'challenge_type'> = 'multiple_choice'
    setCorrectIndex(0)
    setEditor({ challengeKey: '', type, question: '', introduction: '', explanation: '', imageMediaId: null, audioMediaId: null, videoMediaId: null, videoUrl: '', answers: [emptyAnswer(), emptyAnswer()] })
    setError('')
    setNotice('')
  }

  async function openDraft(item: ChallengeEntry, version: Version) {
    const client = getSupabaseClient()
    const [translationResult, answerResult, mediaLinksResult] = await Promise.all([
      client.from('challenge_translations').select('*').eq('challenge_version_id', version.id).eq('language_code', 'nl').maybeSingle(),
      client.from('challenge_answers').select('*').eq('challenge_version_id', version.id).order('display_order'),
      client.from('challenge_version_media').select('media_asset_id,display_order,media_role').eq('challenge_version_id', version.id).order('display_order'),
    ])
    if (translationResult.error || answerResult.error || mediaLinksResult.error) { setError(adminNl.loadError); return }
    const answers = answerResult.data ?? []
    const answerIds = answers.map((answer) => answer.id)
    const mediaIds = (mediaLinksResult.data ?? []).map((row) => row.media_asset_id)
    const [answerTranslationsResult, scoreResult, mediaResult] = await Promise.all([
      answerIds.length
        ? client.from('answer_translations').select('*').eq('language_code', 'nl').in('answer_id', answerIds)
        : Promise.resolve({ data: [], error: null }),
      answerIds.length
        ? client.from('answer_characteristic_scores').select('answer_id,characteristic_id,score').in('answer_id', answerIds)
        : Promise.resolve({ data: [], error: null }),
      mediaIds.length ? client.from('media_assets').select('id,media_type,vimeo_video_id,vimeo_privacy_hash').in('id', mediaIds) : Promise.resolve({ data: [], error: null }),
    ])
    if (answerTranslationsResult.error || scoreResult.error || mediaResult.error) { setError(adminNl.loadError); return }
    const translations = new Map((answerTranslationsResult.data ?? []).map((translation) => [translation.answer_id, translation]))
    const scoresByAnswer = new Map<string, Record<string, number>>()
    for (const score of scoreResult.data ?? []) {
      const scores = scoresByAnswer.get(score.answer_id) ?? {}
      scores[score.characteristic_id] = score.score
      scoresByAnswer.set(score.answer_id, scores)
    }
    setCorrectIndex(answers.findIndex((answer) => answer.is_correct === true))
    const mediaById = new Map((mediaResult.data ?? []).map((asset) => [asset.id, asset]))
    const mediaRows = mediaLinksResult.data ?? []
    const imageMediaId = mediaRows.find((row) => mediaById.get(row.media_asset_id)?.media_type === 'image')?.media_asset_id ?? null
    const audioMediaId = mediaRows.find((row) => mediaById.get(row.media_asset_id)?.media_type === 'audio')?.media_asset_id ?? null
    const videoAsset = mediaRows.map((row) => mediaById.get(row.media_asset_id)).find((asset) => asset?.media_type === 'vimeo')
    const videoMediaId = videoAsset?.id ?? null
    const videoUrl = videoAsset?.vimeo_video_id ? `https://vimeo.com/${videoAsset.vimeo_video_id}${videoAsset.vimeo_privacy_hash ? `/${videoAsset.vimeo_privacy_hash}` : ''}` : ''
    setEditor({
      challengeId: item.id, challengeVersionId: version.id, challengeKey: item.challenge_key,
      type: version.challenge_type, question: translationResult.data?.question ?? '',
      introduction: translationResult.data?.introduction ?? '',
      explanation: translationResult.data?.historical_explanation ?? '',
      imageMediaId, audioMediaId, videoMediaId, videoUrl,
      answers: answers.map((answer) => ({
        label: translations.get(answer.id)?.label ?? '', feedback: translations.get(answer.id)?.feedback ?? '',
        isCorrect: answer.is_correct, points: answer.points, scores: scoresByAnswer.get(answer.id) ?? {},
      })),
    })
    setError('')
    setNotice('')
  }

  async function createVersion(item: ChallengeEntry, version: Version) {
    const { data, error: requestError } = await getSupabaseClient().rpc('duplicate_challenge_version', { _challenge_version_id: version.id })
    if (requestError || !data) { setError(requestError?.message ?? adminNl.saveError); return }
    const copy = { ...version, id: data }
    await openDraft(item, copy)
    setNotice(adminNl.challengeVersionCopied)
    await load()
  }

  function changeType(type: Enums<'challenge_type'>) {
    setEditor((current) => {
      if (!current) return current
      if (type === 'true_false') {
        setCorrectIndex(0)
        return { ...current, type, answers: [
          { ...emptyAnswer(), label: adminNl.trueLabel }, { ...emptyAnswer(), label: adminNl.falseLabel },
        ] }
      }
      setCorrectIndex(type === 'multiple_choice' ? 0 : -1)
      return { ...current, type, answers: [emptyAnswer(), emptyAnswer()] }
    })
  }

  function setAnswer(index: number, key: keyof AnswerDraft, value: string | number | boolean | null) {
    setEditor((current) => current ? ({
      ...current,
      answers: current.answers.map((answer, answerIndex) => answerIndex === index ? { ...answer, [key]: value } : answer),
    }) : current)
  }

  function setScore(answerIndex: number, characteristicId: string, score: number) {
    setEditor((current) => current ? ({
      ...current,
      answers: current.answers.map((answer, index) => index === answerIndex
        ? { ...answer, scores: { ...answer.scores, [characteristicId]: score } }
        : answer),
    }) : current)
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!editor) return
    if (editor.answers.length < 2 || editor.answers.some((answer) => !answer.label.trim()) ||
      (editor.type !== 'dilemma' && editor.answers.filter((_, index) => index === correctIndex).length !== 1)) {
      setError(adminNl.challengeNeedsAnswers)
      return
    }
    const vimeo = editor.videoUrl.trim() ? parseVimeoUrl(editor.videoUrl.trim()) : null
    if (editor.videoUrl.trim() && !vimeo) { setError(adminNl.vimeoUrlError); return }
    setSaving(true)
    setError('')
    setNotice('')
    const client = getSupabaseClient()
    let challengeId = editor.challengeId
    let versionId = editor.challengeVersionId
    try {
      const { data: userData } = await client.auth.getUser()
      if (!challengeId) {
        const { data: challenge, error: createError } = await client.from('challenges').insert({
          challenge_key: editor.challengeKey || slugify(editor.question), created_by: userData.user?.id,
        }).select('id').single()
        if (createError) throw createError
        challengeId = challenge.id
        const { data: version, error: versionError } = await client.from('challenge_versions').insert({
          challenge_id: challengeId, version_number: 1, challenge_type: editor.type, created_by: userData.user?.id,
        }).select('id').single()
        if (versionError) {
          await client.from('challenges').delete().eq('id', challengeId)
          throw versionError
        }
        versionId = version.id
      }
      if (!versionId) throw new Error(adminNl.saveError)
      let videoMediaId = editor.videoMediaId
      if (vimeo && !videoMediaId) {
        const { data: mediaAsset, error: mediaError } = await client.from('media_assets').insert({
          media_type: 'vimeo', vimeo_video_id: vimeo.id, vimeo_privacy_hash: vimeo.hash,
        }).select('id').single()
        if (mediaError) throw mediaError
        videoMediaId = mediaAsset.id
      }
      const { error: clearMediaError } = await client.from('challenge_version_media').delete().eq('challenge_version_id', versionId)
      if (clearMediaError) throw clearMediaError
      const challengeMedia = [
        editor.imageMediaId && { media_asset_id: editor.imageMediaId, media_role: 'prompt' as const },
        editor.audioMediaId && { media_asset_id: editor.audioMediaId, media_role: 'supporting' as const },
        videoMediaId && { media_asset_id: videoMediaId, media_role: 'supporting' as const },
      ].filter((item): item is { media_asset_id: string; media_role: 'prompt' | 'supporting' } => Boolean(item))
      if (challengeMedia.length) {
        const { error: attachMediaError } = await client.from('challenge_version_media').insert(challengeMedia.map((item, index) => ({ challenge_version_id: versionId!, ...item, display_order: index + 1 })))
        if (attachMediaError) throw attachMediaError
      }
      const { error: contentError } = await client.from('challenge_translations').upsert({
        challenge_version_id: versionId, language_code: 'nl', question: editor.question.trim(),
        introduction: editor.introduction.trim(), historical_explanation: editor.explanation.trim(),
      }, { onConflict: 'challenge_version_id,language_code' })
      if (contentError) throw contentError
      const { error: clearAnswersError } = await client.from('challenge_answers').delete().eq('challenge_version_id', versionId)
      if (clearAnswersError) throw clearAnswersError
      const { error: clearTraitsError } = await client.from('challenge_version_characteristics').delete().eq('challenge_version_id', versionId)
      if (clearTraitsError) throw clearTraitsError
      const options = editor.answers.map((answer, index) => ({
        challenge_version_id: versionId!, answer_key: answerKey(answer.label, index), display_order: index + 1,
        is_correct: editor.type === 'dilemma' ? (correctIndex < 0 ? null : index === correctIndex) : index === correctIndex,
        points: Number(answer.points) || 0,
      }))
      const { data: insertedAnswers, error: insertAnswersError } = await client.from('challenge_answers').insert(options).select('id,answer_key')
      if (insertAnswersError || !insertedAnswers) throw insertAnswersError ?? new Error(adminNl.saveError)
      const translations = insertedAnswers.map((answer, index) => ({
        answer_id: answer.id, challenge_version_id: versionId!, language_code: 'nl',
        label: editor.answers[index].label.trim(), feedback: editor.answers[index].feedback.trim(),
      }))
      const { error: answerTranslationsError } = await client.from('answer_translations').insert(translations)
      if (answerTranslationsError) throw answerTranslationsError
      if (editor.type === 'dilemma' && characteristics.length) {
        const { error: traitsError } = await client.from('challenge_version_characteristics').insert(
          characteristics.map((characteristic) => ({ challenge_version_id: versionId!, characteristic_id: characteristic.id })),
        )
        if (traitsError) throw traitsError
        const scoreRows = insertedAnswers.flatMap((answer, index) => characteristics.map((characteristic) => ({
          challenge_version_id: versionId!, answer_id: answer.id, characteristic_id: characteristic.id,
          score: Math.max(0, Math.min(3, Number(editor.answers[index].scores[characteristic.id] ?? 0))),
        })))
        const { error: scoresError } = await client.from('answer_characteristic_scores').insert(scoreRows)
        if (scoresError) throw scoresError
      }
      setEditor(null)
      setNotice(adminNl.challengeSaved)
      await load()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : adminNl.saveError)
      if (!editor.challengeVersionId && challengeId) await client.from('challenges').delete().eq('id', challengeId)
    } finally {
      setSaving(false)
    }
  }

  async function publish(version: Version) {
    setError('')
    const { error: publishError } = await getSupabaseClient().from('challenge_versions').update({
      status: 'published', published_at: new Date().toISOString(),
    }).eq('id', version.id)
    if (publishError) setError(publishError.message)
    else { setNotice(adminNl.challengePublished); await load() }
  }

  return (
    <section className="admin-page-content">
      <div className="page-heading">
        <div><p className="eyebrow">Museum de Locht</p><h1>{adminNl.challenges}</h1></div>
        <button className="button button-primary" onClick={startNew}><Plus size={17} aria-hidden="true" />{adminNl.newChallenge}</button>
      </div>
      {error && <p className="notice notice-error" role="alert">{error}</p>}
      {notice && <p className="notice notice-success" role="status">{notice}</p>}
      {editor && (
        <form className="admin-panel admin-form-grid" onSubmit={save}>
          <div className="panel-heading"><h2>{editor.challengeVersionId ? adminNl.editDraft : adminNl.createChallenge}</h2></div>
          {!editor.challengeId && <label>{adminNl.challengeKey}<input required pattern="[a-z0-9][a-z0-9-]{1,63}" value={editor.challengeKey} placeholder={slugify(editor.question)} onChange={(e) => setEditor({ ...editor, challengeKey: e.target.value })} /></label>}
          <label>{adminNl.challengeType}
            <select value={editor.type} onChange={(e) => changeType(e.target.value as Enums<'challenge_type'>)}>
              <option value="multiple_choice">{adminNl.multipleChoice}</option><option value="dilemma">{adminNl.dilemma}</option><option value="true_false">{adminNl.trueFalse}</option>
            </select>
          </label>
          <label>{adminNl.question}<textarea rows={3} required value={editor.question} onChange={(e) => setEditor({ ...editor, question: e.target.value })} /></label>
          <label>{adminNl.introduction}<textarea rows={2} value={editor.introduction} onChange={(e) => setEditor({ ...editor, introduction: e.target.value })} /></label>
          <label>{adminNl.explanation}<textarea rows={3} value={editor.explanation} onChange={(e) => setEditor({ ...editor, explanation: e.target.value })} /></label>
          <div className="media-editor-grid">
            <MediaAssetField kind="image" label={adminNl.challengeImage} mediaId={editor.imageMediaId} onChange={(imageMediaId) => setEditor({ ...editor, imageMediaId })} />
            <MediaAssetField kind="audio" label={adminNl.challengeAudio} mediaId={editor.audioMediaId} onChange={(audioMediaId) => setEditor({ ...editor, audioMediaId })} />
          </div>
          <label>{adminNl.challengeVideo}<input type="url" maxLength={500} value={editor.videoUrl} placeholder="https://vimeo.com/123456789" onChange={(event) => setEditor({ ...editor, videoUrl: event.target.value, videoMediaId: null })} /></label>
          <fieldset className="answer-fieldset"><legend>{adminNl.answerOptions}</legend>
            {editor.answers.map((answer, index) => (
              <div className="answer-editor" key={index}>
                <div className="answer-editor-heading"><strong>{adminNl.answerLabel} {index + 1}</strong>
                  {editor.answers.length > 2 && <button type="button" className="icon-button danger" title={adminNl.remove} onClick={() => {
                    setEditor({ ...editor, answers: editor.answers.filter((_, i) => i !== index) })
                    if (correctIndex === index) setCorrectIndex(-1)
                    else if (correctIndex > index) setCorrectIndex(correctIndex - 1)
                  }}><Trash2 size={15} /></button>}
                </div>
                <label>{adminNl.answerLabel}<input required value={answer.label} onChange={(e) => setAnswer(index, 'label', e.target.value)} /></label>
                <label>{adminNl.feedback}<textarea rows={2} value={answer.feedback} onChange={(e) => setAnswer(index, 'feedback', e.target.value)} /></label>
                {editor.type !== 'dilemma' && <label className="check-line"><input type="radio" name="correct-answer" checked={correctIndex === index} onChange={() => setCorrectIndex(index)} />{adminNl.correctAnswer}</label>}
                {editor.type === 'dilemma' && <label className="check-line"><input type="checkbox" checked={correctIndex === index} onChange={(e) => setCorrectIndex(e.target.checked ? index : correctIndex === index ? -1 : correctIndex)} />{adminNl.correctAnswer}</label>}
                <label>{adminNl.points}<input type="number" min="0" step="1" value={answer.points} onChange={(e) => setAnswer(index, 'points', Number(e.target.value))} /></label>
                {editor.type === 'dilemma' && <div className="score-grid"><strong>{adminNl.characteristicScores}</strong>
                  {characteristics.map((characteristic) => <label key={characteristic.id}>{characteristic.name}<select value={answer.scores[characteristic.id] ?? 0} onChange={(e) => setScore(index, characteristic.id, Number(e.target.value))}><option value={0}>0</option><option value={1}>1</option><option value={2}>2</option><option value={3}>3</option></select></label>)}
                </div>}
              </div>
            ))}
            <button type="button" className="button button-secondary" onClick={() => setEditor({ ...editor, answers: [...editor.answers, emptyAnswer()] })}><Plus size={15} />{adminNl.addAnswer}</button>
          </fieldset>
          <div className="form-actions">
            <button className="button button-primary" disabled={saving}>{saving ? adminNl.saving : adminNl.saveDraft}</button>
            <button type="button" className="button button-quiet" onClick={() => setEditor(null)}>{adminNl.cancel}</button>
          </div>
        </form>
      )}
      <div className="admin-panel">
        {loading ? <p>{adminNl.loading}</p> : items.length === 0 ? <p className="empty-state">{adminNl.noChallenges}</p> : (
          <div className="content-list">
            {items.map((item) => (
              <article className="content-list-item" key={item.id}>
                <div className="content-list-title"><div><h2>{item.versions[0]?.translation?.question ?? item.challenge_key}</h2><code>{item.challenge_key}</code></div></div>
                <div className="version-list">
                  {item.versions.map((version) => (
                    <div className="version-row" key={version.id}>
                      <span><span className={`status-dot status-${version.status}`} />{adminNl.version} {version.version_number} · {typeName(version.challenge_type)} · {statusText(version.status)}</span>
                      <div className="row-actions">
                        {version.status === 'draft' && <>
                          <button className="icon-button" title={adminNl.editDraft} onClick={() => void openDraft(item, version)}><Edit3 size={16} /></button>
                          <button className="button button-small button-secondary" onClick={() => void publish(version)}><Check size={15} />{adminNl.publish}</button>
                        </>}
                        {version.status === 'published' && <button className="button button-small button-secondary" onClick={() => void createVersion(item, version)}><RotateCw size={15} />{adminNl.editAsNewVersion}</button>}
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

function typeName(type: string) {
  if (type === 'true_false') return adminNl.trueFalse
  if (type === 'dilemma') return adminNl.dilemma
  return adminNl.multipleChoice
}

function statusText(status: string) {
  if (status === 'published') return adminNl.published
  if (status === 'archived') return adminNl.archived
  return adminNl.draft
}

function answerKey(label: string, index: number) {
  const base = slugify(label).slice(0, 56) || `option-${index + 1}`
  return `${base}-${index + 1}`
}

function parseVimeoUrl(value: string): { id: string; hash: string | null } | null {
  try {
    const url = new URL(value)
    if (!['vimeo.com', 'www.vimeo.com', 'player.vimeo.com'].includes(url.hostname.toLowerCase()) || url.protocol !== 'https:') return null
    const id = url.pathname.match(/(?:^|\/)(?:video\/)?(\d{1,20})(?:\/|$)/)?.[1]
    if (!id) return null
    const hash = url.searchParams.get('h') ?? url.pathname.match(/\/(\d{1,20})\/([A-Za-z0-9_-]{1,128})\/?$/)?.[2] ?? null
    return { id, hash }
  } catch { return null }
}
