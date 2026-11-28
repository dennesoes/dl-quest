import type { PropsWithChildren } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import { BarChart3, Compass, DoorOpen, MapPinned, ScrollText, Sparkles, UserRound, Award, QrCode } from 'lucide-react'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '../lib/database.types'
import { adminNl } from '../i18n/nl'

const navigation = [
  { to: '/admin/dashboard', label: adminNl.dashboard, icon: BarChart3 },
  { to: '/admin/locations', label: adminNl.locations, icon: MapPinned },
  { to: '/admin/challenges', label: adminNl.challenges, icon: Compass },
  { to: '/admin/quests', label: adminNl.quests, icon: ScrollText },
  { to: '/admin/characteristics', label: adminNl.characteristics, icon: Sparkles },
  { to: '/admin/profiles', label: adminNl.profiles, icon: UserRound },
  { to: '/admin/badges', label: adminNl.badges, icon: Award },
  { to: '/admin/qr-codes', label: adminNl.qrCodes, icon: QrCode },
]

export function AdminShell({
  children,
  client,
  role,
}: PropsWithChildren<{ client: SupabaseClient<Database>; role: string }>) {
  const navigate = useNavigate()

  async function signOut() {
    await client.auth.signOut()
    navigate('/admin', { replace: true })
  }

  return (
    <div className="admin-app">
      <aside className="admin-sidebar">
        <div className="admin-brand"><img className="museum-brand-logo admin-brand-logo" src="/brand/museum-de-locht-logo.png" alt="Museum de Locht" /></div>
        <nav aria-label="Beheernavigatie">
          {navigation.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} className={({ isActive }) => `admin-nav-link${isActive ? ' is-active' : ''}`}>
              <Icon size={18} aria-hidden="true" /><span>{label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <span className="role-chip">{role}</span>
          <button className="button button-quiet" onClick={signOut}><DoorOpen size={16} aria-hidden="true" />{adminNl.signOut}</button>
        </div>
      </aside>
      <div className="admin-main">
        <header className="admin-topbar"><strong>Museum de Locht</strong><span>{adminNl.welcomeAdmin}</span></header>
        <main className="admin-content">{children}</main>
      </div>
    </div>
  )
}
