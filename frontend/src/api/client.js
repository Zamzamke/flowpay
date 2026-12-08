import axios from 'axios'

import { tokens } from './tokens'

// In development this is '/api', which the Vite dev server forwards to Django.
export const API_URL = import.meta.env.VITE_API_URL || '/api'

const REFRESH_PATH = '/auth/token/refresh/'

// Endpoints that must never trigger a token refresh: they either don't use
// a token or are the refresh call itself.
const NO_REFRESH_PATHS = ['/auth/token/', REFRESH_PATH, '/auth/register/', '/auth/logout/']

export const api = axios.create({ baseURL: API_URL })

// Called when the session can't be recovered (refresh token missing,
// expired or blacklisted). AuthContext sets this to log the user out.
let onSessionExpired = () => {}
export function setSessionExpiredHandler(handler) {
  onSessionExpired = handler
}

// Attach the access token to every request.
api.interceptors.request.use((config) => {
  const access = tokens.getAccess()
  if (access) config.headers.Authorization = `Bearer ${access}`
  return config
})

// One refresh at a time. If several requests fail with 401 together they all
// wait for the same refresh. This matters because the backend blacklists a
// refresh token once it's used: two parallel refreshes would end the session.
let refreshInFlight = null

export function refreshAccessToken() {
  if (!refreshInFlight) {
    const refresh = tokens.getRefresh()
    refreshInFlight = (
      refresh
        ? axios.post(`${API_URL}${REFRESH_PATH}`, { refresh }).then(({ data }) => {
            // Rotation: the response carries a new refresh token too.
            tokens.set({ access: data.access, refresh: data.refresh })
            return data.access
          })
        : Promise.reject(new Error('No refresh token'))
    ).finally(() => {
      refreshInFlight = null
    })
  }
  return refreshInFlight
}

// On 401, refresh once and retry the original request.
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config
    const shouldRefresh =
      error.response?.status === 401 &&
      original &&
      !original._retried &&
      !NO_REFRESH_PATHS.includes(original.url)

    if (!shouldRefresh) throw error

    original._retried = true
    try {
      const access = await refreshAccessToken()
      original.headers.Authorization = `Bearer ${access}`
      return api(original)
    } catch {
      tokens.clear()
      onSessionExpired()
      throw error
    }
  },
)
