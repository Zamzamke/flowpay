import { useAuth } from '../auth/useAuth'

// Placeholder until the dashboard step: confirms the protected area and the
// authenticated profile call work end to end.
export function DashboardPage() {
  const { user } = useAuth()
  return (
    <section>
      <h1>Welcome, {user.first_name || user.username}</h1>
      <p className="muted">Signed in as {user.email}. Your dashboard is coming next.</p>
    </section>
  )
}
