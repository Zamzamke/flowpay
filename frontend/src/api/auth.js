import { api } from './client'
import { tokens } from './tokens'

export async function login(username, password) {
  const { data } = await api.post('/auth/token/', { username, password })
  tokens.set({ access: data.access, refresh: data.refresh })
}

// Sign up or log in with the ID token from Google's sign-in button.
// Returns true when the server created a new account.
export async function loginWithGoogle(credential) {
  const { data } = await api.post('/auth/google/', { credential })
  tokens.set({ access: data.access, refresh: data.refresh })
  return data.created
}

export async function register({ username, email, password }) {
  const { data } = await api.post('/auth/register/', { username, email, password })
  return data
}

export async function getProfile() {
  const { data } = await api.get('/auth/profile/')
  return data
}

export async function logout() {
  const refresh = tokens.getRefresh()
  tokens.clear()
  if (refresh) {
    // Blacklist the refresh token on the server. If this fails (e.g. offline)
    // the tokens are already gone from this browser, so the user is still
    // logged out here; the refresh token simply expires on its own.
    await api.post('/auth/logout/', { refresh }).catch(() => {})
  }
}
