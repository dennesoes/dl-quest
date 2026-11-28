import { useState } from 'react'
import type { FormEvent } from 'react'
import { ArrowRight, QrCode } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { nl } from '../i18n/nl'
import { isSupabaseConfigured } from '../lib/supabase'

export function WelcomePage() {
  const backendConfigured = isSupabaseConfigured()
  const navigate = useNavigate()
  const [code, setCode] = useState('')
  const [loading, setLoading] = useState(false)

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const value = code.trim()
    if (!value || !backendConfigured || loading) return
    setLoading(true)
    navigate(`/quest/${encodeURIComponent(value)}`)
  }

  return (
    <main className="story-page">
      <div className="story-card welcome-card">
        <section className="welcome-copy">
          <img className="museum-brand-logo" src="/brand/museum-de-locht-logo.png" alt="Museum de Locht" />
          <p className="eyebrow">{nl.visitorEyebrow}</p>
          <h1>{nl.welcomeTitle}</h1>
          <p className="intro">{nl.introduction}</p>
          <form className="access-form" onSubmit={submit}>
            <label htmlFor="quest-code">{nl.questAccessLabel}</label>
            <div className="input-row">
              <input id="quest-code" name="quest-code" autoComplete="off" required maxLength={32} placeholder={nl.questCodePlaceholder} value={code} onChange={(event) => setCode(event.target.value)} />
              <button type="submit" aria-label={nl.submitQuestCode} disabled={!backendConfigured || loading}>
                {loading ? <span className="button-spinner" /> : <ArrowRight aria-hidden="true" />}
              </button>
            </div>
            <p className="form-hint"><QrCode aria-hidden="true" size={16} /> {nl.qrHint}</p>
          </form>
          {!backendConfigured && <p className="notice notice-error" role="status">{nl.supabaseMissing}</p>}
          <footer>
            <Link to="/admin">{nl.staffLink}</Link>
            <span>•</span>
            <span>{nl.location}</span>
          </footer>
        </section>
        <aside className="welcome-art" aria-hidden="true">
          <span className="welcome-art-caption">Samen op ontdekking</span>
          <img src="/brand/sefke-doortje.png" alt="" />
        </aside>
        <div className="brand-ribbon" aria-hidden="true" />
      </div>
    </main>
  )
}
