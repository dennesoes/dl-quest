import { useState } from 'react'
import type { FormEvent } from 'react'
import { LockKeyhole } from 'lucide-react'
import { adminNl } from '../i18n/nl'
import { getSupabaseClient } from '../lib/supabase'

export function AdminLoginPage({ denied = false }: { denied?: boolean }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setBusy(true)
    const { error: authError } = await getSupabaseClient().auth.signInWithPassword({ email, password })
    setBusy(false)
    if (authError) setError(adminNl.loginFailed)
  }

  return (
    <main className="admin-login-page">
      <section className="admin-login-card">
        <div className="admin-brand"><img className="museum-brand-logo admin-login-logo" src="/brand/museum-de-locht-logo.png" alt="Museum de Locht" /></div>
        <div className="icon-disc"><LockKeyhole aria-hidden="true" /></div>
        <p className="eyebrow">{adminNl.loginTitle}</p>
        <h1>{adminNl.loginSubtitle}</h1>
        {denied && <p className="notice notice-error" role="alert">{adminNl.noAdminAccess}</p>}
        <form className="admin-form" onSubmit={submit}>
          <label htmlFor="admin-email">{adminNl.email}</label>
          <input id="admin-email" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
          <label htmlFor="admin-password">{adminNl.password}</label>
          <input id="admin-password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          {error && <p className="notice notice-error" role="alert">{error}</p>}
          <button className="button button-primary button-wide" disabled={busy}>
            {busy ? adminNl.signingIn : adminNl.signIn}
          </button>
        </form>
        <p className="login-footnote">{adminNl.noAccount}</p>
      </section>
    </main>
  )
}
