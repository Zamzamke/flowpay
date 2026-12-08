// Where the JWTs live.
//
// - The access token is kept only in memory: it is lost on reload and is
//   never written anywhere a script could read later.
// - The refresh token is kept in localStorage so the user stays logged in
//   after a reload. Any script running on the page could read it, which is
//   why the backend keeps it short-lived and rotates it on every refresh.

const REFRESH_KEY = 'flowpay.refresh'

let accessToken = null

export const tokens = {
  getAccess: () => accessToken,
  getRefresh: () => localStorage.getItem(REFRESH_KEY),

  set({ access, refresh }) {
    if (access !== undefined) accessToken = access
    if (refresh !== undefined) localStorage.setItem(REFRESH_KEY, refresh)
  },

  clear() {
    accessToken = null
    localStorage.removeItem(REFRESH_KEY)
  },
}
