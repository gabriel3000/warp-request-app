import { Link } from 'react-router-dom'
import { useAuthStore } from '../stores/authStore'
import { useForms } from '../lib/useForms'

export function DashboardPage() {
  const user = useAuthStore((s) => s.user)
  const { forms, error } = useForms()

  return (
    <section>
      <div className="page-header">
        <h1>Welcome back{user?.name ? `, ${user.name}` : ''}</h1>
      </div>

      {error && <p className="error">{error}</p>}
      {!forms && !error && <p className="muted">Loading…</p>}

      <div className="stat-grid">
        {forms?.map((f) => (
          <Link key={f.id} to={`/submissions?form=${f.id}`} className="card stat">
            <span className="stat-value">{f.submissionCount}</span>
            <span className="stat-label">
              {f.name}
              <br />
              <span className="muted">{f.site.name}</span>
            </span>
          </Link>
        ))}
      </div>
    </section>
  )
}
