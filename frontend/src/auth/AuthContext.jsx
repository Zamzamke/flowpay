import { useCallback, useEffect, useMemo, useState } from 'react'

import * as authApi from '../api/auth'
import { refreshAccessToken, setSessionExpiredHandler } from '../api/client'
import { tokens } from '../api/tokens'
import { AuthContext } from './context'

// Holds who is logged in and exposes login / loginWithGoogle / register / logout.
//
// status is 'loading' while an existing session is restored on page load,
// then 'authenticated' or 'anonymous'.
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [status, setStatus] = useState('loading')

  const endSession = useCallback(() => {
    setUser(null)
    setStatus('anonymous')
  }, [])

  // If any API call finds the session can't be refreshed, log out here.
  useEffect(() => {
    setSessionExpiredHandler(endSession)
    return () => setSessionExpiredHandler(() => {})
  }, [endSession])

  // On page load, restore the session from the stored refresh token.
  useEffect(() => {
    let cancelled = false
    async function restore() {
      if (!tokens.getRefresh()) {
        setStatus('anonymous')
        return
      }
      try {
        await refreshAccessToken()
        const profile = await authApi.getProfile()
        if (!cancelled) {
          setUser(profile)
          setStatus('authenticated')
        }
      } catch {
        tokens.clear()
        if (!cancelled) endSession()
      }
    }
    restore()
    return () => {
      cancelled = true
    }
  }, [endSession])

  const login = useCallback(async (username, password) => {
    await authApi.login(username, password)
    const profile = await authApi.getProfile()
    setUser(profile)
    setStatus('authenticated')
  }, [])

  // Signs up or logs in, whichever the Google account needs.
  const loginWithGoogle = useCallback(async (credential) => {
    await authApi.loginWithGoogle(credential)
    const profile = await authApi.getProfile()
    setUser(profile)
    setStatus('authenticated')
  }, [])

  const register = useCallback(
    async ({ username, email, password }) => {
      await authApi.register({ username, email, password })
      // Log straight in after a successful sign-up.
      await login(username, password)
    },
    [login],
  )

  const logout = useCallback(async () => {
    await authApi.logout()
    endSession()
  }, [endSession])

  const value = useMemo(
    () => ({ user, status, login, loginWithGoogle, register, logout }),
    [user, status, login, loginWithGoogle, register, logout],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
