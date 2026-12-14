import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useAuthStore } from '../stores/authStore'

const links = [
  { to: '/dashboard', label: 'Overview' },
  { to: '/submissions', label: 'Submissions' },
  { to: '/forms', label: 'Forms' },
  { to: '/analytics', label: 'Analytics' },
]

export function Layout() {
  const user = useAuthStore((s) => s.user)
  const clearUser = useAuthStore((s) => s.clearUser)
  const navigate = useNavigate()

  async function logout() {
    await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' }).catch(() => {})
    clearUser()
    navigate('/login')
  }

  return (
    <div className="shell">
      <header className="topbar">
        <span className="brand">WarpRequest</span>
        <nav>
          {links.map((l) => (
            <NavLink key={l.to} to={l.to}>
              {l.label}
            </NavLink>
          ))}
        </nav>
        <div className="account">
          <span className="muted">{user?.email}</span>
          <button className="btn-ghost" onClick={logout}>
            Log out
          </button>
        </div>
      </header>
      <main className="content">
        <Outlet />
      </main>
    </div>
  )
}
