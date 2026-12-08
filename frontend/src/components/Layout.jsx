import { NavLink, Outlet, useNavigate } from 'react-router-dom'

import { useAuth } from '../auth/useAuth'
import { Logo } from './Logo'

export function Layout() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()

  async function handleLogout() {
    await logout()
    navigate('/login', { replace: true })
  }

  return (
    <div className="app">
      <header className="app-header">
        <NavLink to="/dashboard" className="brand" aria-label="FlowPay dashboard">
          <Logo size={26} />
        </NavLink>
        <nav className="app-nav">
          <NavLink to="/dashboard">
            Dashboard
          </NavLink>
          <NavLink to="/transactions">Transactions</NavLink>
          <NavLink to="/budgets">Budgets</NavLink>
          <NavLink to="/goals">Goals</NavLink>
          <NavLink to="/categories">Categories</NavLink>
        </nav>
        <div className="app-user">
          <span>{user?.username}</span>
          <button type="button" className="button-link" onClick={handleLogout}>
            Log out
          </button>
        </div>
      </header>
      <main className="app-main">
        <Outlet />
      </main>
    </div>
  )
}
