import { useNavigate } from 'react-router-dom'
import { useAuthStore } from '../stores/authStore'

export function DashboardPage() {
  const user = useAuthStore((s) => s.user)
  const clearUser = useAuthStore((s) => s.clearUser)
  const navigate = useNavigate()

  async function logout() {
    await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' })
    clearUser()
    navigate('/login')
  }

  return (
    <div style={{ padding: '2rem' }}>
      <h1>Dashboard</h1>
      <p>Welcome, {user?.name ?? user?.email}</p>
      <button onClick={logout}>Log out</button>
    </div>
  )
}
