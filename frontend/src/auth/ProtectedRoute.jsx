import { Navigate, Outlet, useLocation } from 'react-router-dom'

import { useAuth } from './useAuth'

// Wraps pages that need a logged-in user. Anonymous visitors are sent to
// /login, remembering where they were going so login can return them there.
//
// This only controls what the browser shows. The real protection is the
// backend, which rejects every API call without a valid token.
export function ProtectedRoute() {
  const { status } = useAuth()
  const location = useLocation()

  if (status === 'loading') {
    return <p className="page-status">Loading…</p>
  }
  if (status === 'anonymous') {
    return <Navigate to="/login" replace state={{ from: location }} />
  }
  return <Outlet />
}

// The opposite: login and register pages send logged-in users to their dashboard.
export function GuestRoute() {
  const { status } = useAuth()
  if (status === 'loading') {
    return <p className="page-status">Loading…</p>
  }
  if (status === 'authenticated') {
    return <Navigate to="/dashboard" replace />
  }
  return <Outlet />
}
