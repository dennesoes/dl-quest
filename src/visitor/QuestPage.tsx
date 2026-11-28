import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { ArrowDownToLine, ArrowLeft, BadgeCheck, Check, Compass, Mail, MapPin, Play, Sparkles, Trophy } from 'lucide-react'
import { nl } from '../i18n/nl'
import { answerChallenge, completeQuest, discoverLocation, downloadDiploma, emailDiploma, loadQuestState, resolveQuest, scanQuestQr, startQuest, type VisitorQuestOverview, type VisitorQuestState } from './api'

export function QuestPage() {
  const { accessCode = '' } = useParams()
  const [searchParams] = useSearchParams()
  const method = searchParams.get('via') === 'qr' ? 'qr' : 'manual'
  const scanToken = searchParams.get('scan') ?? ''
  const [overview, setOverview] = useState<VisitorQuestOverview | null>(null)
  const [state, setState] = useState<VisitorQuestState | null>(null)
  const [view, setView] = useState<'loading' | 'access' | 'introduction' | 'playing' | 'complete'>('loading')
  const [familyName, setFamilyName] = useState('')
  const [loading, setLoading] = useState(false)
  const [busyId, setBusyId] = useState('')
  const [error, setError] = useState('')
  const [feedback, setFeedback] = useState('')
  const [newBadgeIds, setNewBadgeIds] = useState<string[]>([])
  const [confirmStartOver, setConfirmStartOver] = useState(false)
  const [diplomaEmail, setDiplomaEmail] = useState('')
  const [diplomaMessage, setDiplomaMessage] = useState('')
  const [diplomaBusy, setDiplomaBusy] = useState(false)

  useEffect(() => {
    let active = true
    setView('loading')
    setError('')
    void resolveQuest(accessCode, method).then((result) => {
      if (!active) return
      setOverview(result)
      setFamilyName(result.existingSession?.familyName ?? '')
      setView('access')
    }).catch((caught) => {
      if (active) { setError(caught instanceof Error ? caught.message : nl.questStartError); setView('access') }
    })
    return () => { active = false }
  }, [accessCode, method, scanToken])

  const displayedBadges = useMemo(() => state?.badges.filter((badge) => newBadgeIds.includes(badge.id)) ?? [], [state, newBadgeIds])

  async function begin(replaceIdentity = false) {
    setLoading(true); setError(''); setConfirmStartOver(false)
    try {
      const result = await startQuest(accessCode, method, familyName, replaceIdentity)
      let nextState = result.state
      if (scanToken) {
        const scan = await scanQuestQr(nextState.session.id, scanToken)
        nextState = scan.state
        setFeedback(scan.wasNew ? scan.targetType === 'location' ? nl.qrLocationUnlocked : nl.qrChallengeUnlocked : nl.qrAlreadyScanned)
        setNewBadgeIds(scan.newBadgeIds)
      }
      setState(nextState)
      setView('introduction')
      if (!scanToken) setNewBadgeIds([])
    } catch (caught) { setError(caught instanceof Error ? caught.message : nl.questStartError) }
    finally { setLoading(false) }
  }

  async function resume(sessionId: string) {
    setLoading(true); setError('')
    try {
      const result = await loadQuestState(sessionId)
      let nextState = result.state
      if (scanToken) {
        const scan = await scanQuestQr(nextState.session.id, scanToken)
        nextState = scan.state
        setFeedback(scan.wasNew ? scan.targetType === 'location' ? nl.qrLocationUnlocked : nl.qrChallengeUnlocked : nl.qrAlreadyScanned)
        setNewBadgeIds(scan.newBadgeIds)
      }
      setState(nextState)
      setView(nextState.progress.questComplete ? 'complete' : 'playing')
    } catch (caught) { setError(caught instanceof Error ? caught.message : nl.questResumeError) }
    finally { setLoading(false) }
  }

  async function submitAnswer(challengeId: string, answerId: string) {
    if (!state) return
    setBusyId(challengeId); setError(''); setFeedback(''); setNewBadgeIds([])
    try {
      const result = await answerChallenge(state.session.id, challengeId, answerId)
      setState(result.state)
      setFeedback(result.feedback || result.state.challenges.find((item) => item.id === challengeId)?.explanation || nl.answerSaved)
      setNewBadgeIds(result.newBadgeIds)
    } catch (caught) { setError(caught instanceof Error ? caught.message : nl.answerError) }
    finally { setBusyId('') }
  }

  async function discover(locationId: string) {
    if (!state) return
    setBusyId(locationId); setError(''); setNewBadgeIds([])
    try {
      const result = await discoverLocation(state.session.id, locationId)
      setState(result.state)
      if (result.wasNew) setFeedback(nl.locationDiscovered)
      setNewBadgeIds(result.newBadgeIds)
    } catch (caught) { setError(caught instanceof Error ? caught.message : nl.locationError) }
    finally { setBusyId('') }
  }

  async function finish() {
    if (!state) return
    setLoading(true); setError(''); setNewBadgeIds([])
    try {
      const result = await completeQuest(state.session.id)
      setState(result.state)
      setNewBadgeIds(result.newBadgeIds)
      setView('complete')
    } catch (caught) { setError(caught instanceof Error ? caught.message : nl.completeError) }
    finally { setLoading(false) }
  }

  async function downloadCertificate() {
    if (!state) return
    setDiplomaBusy(true); setError(''); setDiplomaMessage('')
    try {
      const file = await downloadDiploma(state.session.id)
      const url = URL.createObjectURL(file)
      const link = document.createElement('a')
      link.href = url
      link.download = 'diploma-museum-de-locht.pdf'
      document.body.append(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (caught) { setError(caught instanceof Error ? caught.message : nl.diplomaError) }
    finally { setDiplomaBusy(false) }
  }

  async function sendCertificate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!state || !diplomaEmail.trim()) return
    setDiplomaBusy(true); setError(''); setDiplomaMessage('')
    try {
      await emailDiploma(state.session.id, diplomaEmail)
      setDiplomaEmail('')
      setDiplomaMessage(nl.diplomaEmailSent)
    } catch (caught) { setError(caught instanceof Error ? caught.message : nl.diplomaEmailError) }
    finally { setDiplomaBusy(false) }
  }

  if (view === 'loading') return <main className="story-page"><section className="story-card visitor-loading" role="status"><span className="button-spinner" />{nl.loadingQuest}</section></main>

  return <main className="quest-page">
    <header className="quest-header"><Link to="/" className="quest-back"><ArrowLeft size={17} />{nl.backToWelcome}</Link><span className="museum-mark">{nl.museumName}</span></header>
    {error && <p className="notice notice-error quest-notice" role="alert">{error}</p>}

    {view === 'access' && overview && <section className="quest-access-card story-card">
      <p className="eyebrow">{nl.visitorEyebrow}</p><h1>{overview.quest.title}</h1>
      <p className="intro">{overview.quest.introduction}</p>
      {overview.quest.description && <p className="quest-description">{overview.quest.description}</p>}
      <div className="quest-meta"><span><Compass size={16} />{overview.quest.estimatedMinutes ? `${overview.quest.estimatedMinutes} ${nl.minutes}` : nl.exploreAtYourPace}</span></div>
      {overview.existingSession && !overview.existingSession.expired && <div className="resume-panel">
        <strong>{overview.existingSession.completed ? nl.questAlreadyCompleted : nl.sessionFound}</strong>
        <p>{overview.existingSession.questTitle}{overview.existingSession.familyName ? ` · ${overview.existingSession.familyName}` : ''}</p>
        <button className="button button-secondary button-wide" disabled={loading} onClick={() => void resume(overview.existingSession!.id)}><Play size={17} />{overview.existingSession.sameQuest ? nl.continueQuest : `${nl.continueQuest}: ${overview.existingSession.questTitle}`}</button>
        <button className="text-button" onClick={() => setConfirmStartOver(true)}>{nl.startNewSession}</button>
      </div>}
      {(!overview.existingSession || overview.existingSession.expired || confirmStartOver) && <form className="start-quest-form" onSubmit={(event) => { event.preventDefault(); if (overview.existingSession && !confirmStartOver && !overview.existingSession.expired) setConfirmStartOver(true); else void begin(Boolean(overview.existingSession)) }}>
        {confirmStartOver && <p className="notice notice-warning" role="status">{nl.startOverConfirm}</p>}
        <label htmlFor="family-name">{nl.familyName} <span>{nl.optional}</span></label>
        <input id="family-name" maxLength={80} value={familyName} onChange={(event) => setFamilyName(event.target.value)} placeholder={nl.familyNamePlaceholder} />
        <button className="button button-primary button-wide" disabled={loading}>{loading ? nl.startingQuest : <><Play size={17} />{confirmStartOver ? nl.confirmStartNew : nl.startQuest}</>}</button>
        {confirmStartOver && <button type="button" className="button button-quiet button-wide" onClick={() => setConfirmStartOver(false)}>{nl.cancel}</button>}
      </form>}
    </section>}

    {view === 'introduction' && state && <section className="quest-introduction story-card">
      <p className="eyebrow">{nl.questIntroduction}</p><h1>{state.quest.title}</h1>
      <img className="quest-mascots" src="/brand/sefke-doortje.png" alt="" aria-hidden="true" />
      {state.quest.cover && <img className="quest-cover-image" src={state.quest.cover.url} alt="" />}
      {state.quest.description && <p className="intro">{state.quest.description}</p>}
      <div className="intro-copy"><p>{state.quest.introduction}</p>{state.quest.startingInstructions && <p><strong>{nl.startingInstructions}</strong><br />{state.quest.startingInstructions}</p>}</div>
      <div className="quest-meta"><span><MapPin size={16} />{state.locations.length} {nl.locations}</span><span><Compass size={16} />{state.challenges.length} {nl.challenges}</span></div>
      {state.session.familyName && <p className="team-name">{nl.teamName}: <strong>{state.session.familyName}</strong></p>}
      <button className="button button-primary button-wide" onClick={() => setView('playing')}><Play size={17} />{nl.startExploring}</button>
    </section>}

    {(view === 'playing' || view === 'complete') && state && <section className="quest-play-view">
      <div className="quest-play-heading"><div><p className="eyebrow">{nl.museumName}</p><h1>{state.quest.title}</h1>{state.session.familyName && <p className="muted-copy">{nl.teamName}: {state.session.familyName}</p>}</div><div className="progress-ring" aria-label={`${state.progress.completed} ${nl.of} ${state.challenges.length}`}><strong>{state.progress.completed}<small>/{state.challenges.length}</small></strong><span>{nl.completed.toLowerCase()}</span></div></div>
      <div className="progress-track"><span style={{ width: `${state.challenges.length ? Math.round(state.progress.completed / state.challenges.length * 100) : 0}%` }} /></div>
      {feedback && <p className="notice notice-success visitor-feedback" role="status">{feedback}</p>}
      {displayedBadges.length > 0 && <div className="badge-unlocked" role="status"><Trophy size={20} /><div><strong>{nl.badgeUnlocked}</strong><span>{displayedBadges.map((badge) => badge.name).join(' · ')}</span></div></div>}

      {view === 'complete' && state.profile && <article className="profile-reveal"><div className="profile-icon">{state.profile.image ? <img src={state.profile.image.url} alt="" /> : <Sparkles size={28} />}</div><p className="eyebrow">{nl.familyCharacter}</p><h2>{state.profile.title}</h2><p>{state.profile.description}</p></article>}

      <section className="visitor-section"><div className="visitor-section-heading"><h2><MapPin size={19} />{nl.museumLocations}</h2><span>{state.locations.filter((item) => item.discovered).length}/{state.locations.length}</span></div>
        <div className="visitor-location-grid">{state.locations.map((location) => <article className={`visitor-location-card${location.discovered ? ' is-discovered' : ''}`} key={location.id}>
          <div className="visitor-card-title"><span className="visitor-location-icon"><MapPin size={18} /></span><h3>{location.name}</h3>{location.discovered && <Check size={18} className="success-icon" />}</div>
          {location.image && <img className="visitor-location-image" src={location.image.url} alt={location.name} loading="lazy" />}
          {location.description && <p>{location.description}</p>}{location.historicalBackground && <details><summary>{nl.readMore}</summary><p>{location.historicalBackground}</p></details>}
          {!location.discovered && view !== 'complete' && <button className="button button-small button-secondary" disabled={busyId === location.id} onClick={() => void discover(location.id)}>{busyId === location.id ? nl.saving : nl.markDiscovered}</button>}
        </article>)}</div>
      </section>

      <section className="visitor-section"><div className="visitor-section-heading"><h2><Compass size={19} />{nl.challenges}</h2><span>{state.progress.completed}/{state.challenges.length}</span></div>
        <div className="visitor-challenge-list">{state.challenges.map((challenge) => <article className={`visitor-challenge-card${challenge.completed ? ' is-complete' : challenge.unlocked ? '' : ' is-locked'}`} key={challenge.id}>
          <div className="visitor-card-title"><span className="challenge-number">{challenge.completed ? <Check size={17} /> : challenge.unlocked ? challenge.order : <span>🔒</span>}</span><div><h3>{challenge.question}</h3><p>{challenge.locationName}{!challenge.mandatory && ` · ${nl.optionalChallenge}`}</p></div></div>
          {!challenge.unlocked && <p className="muted-copy">{nl.lockedChallenge}</p>}
          {challenge.unlocked && challenge.introduction && <p className="challenge-intro">{challenge.introduction}</p>}
          {challenge.unlocked && challenge.media.map((media) => media.type === 'image'
            ? <img className="challenge-media-image" key={media.id} src={media.url} alt={challenge.question} loading="lazy" />
            : media.type === 'audio'
              ? <audio className="challenge-media-audio" key={media.id} controls preload="none" src={media.url}>{nl.audioUnsupported}</audio>
              : <div className="vimeo-frame" key={media.id}><iframe src={media.url} title={challenge.question} loading="lazy" allow="autoplay; fullscreen; picture-in-picture" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen /></div>)}
          {challenge.unlocked && !challenge.completed && <div className="answer-list">{challenge.answers.map((answer) => <button className="answer-choice" key={answer.id} disabled={busyId === challenge.id} onClick={() => void submitAnswer(challenge.id, answer.id)}>{answer.label}{busyId === challenge.id && <span className="button-spinner" />}</button>)}</div>}
          {challenge.completed && <div className="completed-answer"><BadgeCheck size={16} /><span>{nl.challengeCompleted}</span></div>}
          {challenge.completed && challenge.explanation && <details><summary>{nl.historicalExplanation}</summary><p>{challenge.explanation}</p></details>}
        </article>)}</div>
      </section>

      {state.badges.length > 0 && <section className="visitor-section"><div className="visitor-section-heading"><h2><Trophy size={19} />{nl.badges}</h2><span>{state.badges.filter((badge) => badge.earned).length}/{state.badges.length}</span></div><div className="visitor-badge-grid">{state.badges.map((badge) => <article className={`visitor-badge${badge.earned ? ' is-earned' : ''}`} key={badge.id}><span>{badge.image ? <img src={badge.image.url} alt="" loading="lazy" /> : <Trophy size={18} />}</span><div><strong>{badge.name || nl.badge}</strong><p>{badge.earned ? badge.description : nl.badgeNotEarned}</p></div>{badge.earned && <Check size={18} className="success-icon" />}</article>)}</div></section>}

      {view === 'playing' && state.progress.allMandatoryComplete && <button className="button button-primary button-wide finish-quest-button" disabled={loading} onClick={() => void finish()}>{loading ? nl.finishingQuest : <><Trophy size={17} />{nl.finishQuest}</>}</button>}
      {view === 'complete' && !state.profile && <p className="notice notice-warning">{nl.profilePending}</p>}
      {view === 'complete' && <div className="completion-card"><Trophy size={24} /><h2>{nl.questFinished}</h2><p>{nl.thankYouForPlaying}</p>
        <div className="diploma-panel">
          <button className="button button-primary button-wide" disabled={diplomaBusy || !state.profile} onClick={() => void downloadCertificate()}>{diplomaBusy ? nl.diplomaWorking : <><ArrowDownToLine size={18} />{nl.downloadDiploma}</>}</button>
          <form className="diploma-email-form" onSubmit={(event) => void sendCertificate(event)}>
            <label htmlFor="diploma-email">{nl.emailDiplomaOptional}</label>
            <input id="diploma-email" type="email" autoComplete="email" maxLength={254} value={diplomaEmail} onChange={(event) => setDiplomaEmail(event.target.value)} placeholder={nl.emailPlaceholder} />
            <p className="privacy-hint">{nl.emailPrivacyHint}</p>
            <button type="submit" className="button button-secondary button-wide" disabled={diplomaBusy || !state.profile || !diplomaEmail.trim()}>{diplomaBusy ? nl.diplomaWorking : <><Mail size={17} />{nl.emailDiploma}</>}</button>
          </form>
          {diplomaMessage && <p className="notice notice-success" role="status">{diplomaMessage}</p>}
        </div>
      </div>}
      <footer className="quest-footer"><Link to="/">{nl.backToWelcome}</Link><span>{nl.sessionExpiresAt} {new Date(state.session.expiresAt).toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' })}</span></footer>
    </section>}
  </main>
}
