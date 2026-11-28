import { Link } from 'react-router-dom'
import { nl } from '../i18n/nl'

export function NotFoundPage() {
  return (
    <main className="admin-page">
      <section className="admin-card">
        <p className="eyebrow">{nl.notFoundEyebrow}</p>
        <h1>{nl.notFoundTitle}</h1>
        <Link className="text-link" to="/">{nl.backToStart}</Link>
      </section>
    </main>
  )
}
