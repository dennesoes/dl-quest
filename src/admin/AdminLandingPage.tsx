import { useEffect, useState } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import type { Session } from '@supabase/supabase-js'
import { adminNl } from '../i18n/nl'
import { getSupabaseClient } from '../lib/supabase'
import { AdminLoginPage } from './AdminLoginPage'
import { AdminShell } from './AdminShell'
import { DashboardPage } from './pages/DashboardPage'
import { LocationsPage } from './pages/LocationsPage'
import { ChallengesPage } from './pages/ChallengesPage'
import { QuestsPage } from './pages/QuestsPage'
import { CharacteristicsPage } from './pages/CharacteristicsPage'
import { ProfileCharactersPage } from './pages/ProfileCharactersPage'
import { BadgesPage } from './pages/BadgesPage'
import { QRCodesPage } from './pages/QRCodesPage'

type AdminRole = 'owner' | 'editor' | 'analyst'

export function AdminLandingPage() {
  const [client, setClient] = useState<ReturnType<typeof getSupabaseClient> | null>(null)
  const [configurationError, setConfigurationError] = useState(false)
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  const [role, setRole] = useState<AdminRole | null | undefined>(undefined)

  useEffect(() => {
    try {
      setClient(getSupabaseClient())
    } catch {
      setConfigurationError(true)
    }
  }, [])

  useEffect(() => {
    if (!client) return
    let active = true
    const { data: { subscription } } = client.auth.onAuthStateChange((_event, nextSession) => {
      if (active) setSession(nextSession)
    })
    void client.auth.getSession().then(({ data, error }) => {
      if (active) setSession(error ? null : data.session)
    })
    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [client])

  useEffect(() => {
    if (!client || session === undefined) return
    if (!session) {
      setRole(null)
      return
    }
    let active = true
    setRole(undefined)
    void client.from('admin_roles').select('role').eq('user_id', session.user.id).maybeSingle()
      .then(({ data, error }) => {
        if (!active) return
        const candidate = !error && data?.role
        setRole(candidate === 'owner' || candidate === 'editor' || candidate === 'analyst' ? candidate : null)
      })
    return () => { active = false }
  }, [client, session])

  if (configurationError) return <MessagePage message={adminNl.notConfigured} />
  if (!client || session === undefined || (session && role === undefined)) {
    return <MessagePage message={adminNl.loading} />
  }
  if (!session) return <AdminLoginPage />
  if (!role) return <AdminLoginPage denied />

  return (
    <AdminShell client={client} role={role}>
      <Routes>
        <Route index element={<Navigate to="dashboard" replace />} />
        <Route path="dashboard" element={<DashboardPage />} />
        <Route path="locations" element={<LocationsPage />} />
        <Route path="challenges" element={<ChallengesPage />} />
        <Route path="quests" element={<QuestsPage />} />
        <Route path="characteristics" element={<CharacteristicsPage />} />
        <Route path="profiles" element={<ProfileCharactersPage />} />
        <Route path="badges" element={<BadgesPage />} />
        <Route path="qr-codes" element={<QRCodesPage />} />
        <Route path="*" element={<Navigate to="dashboard" replace />} />
      </Routes>
    </AdminShell>
  )
}

function MessagePage({ message }: { message: string }) {
  return <main className="admin-loading" role="status">{message}</main>
}
