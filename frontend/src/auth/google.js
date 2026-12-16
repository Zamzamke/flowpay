// The Google OAuth client ID. It is public (Google shows it to every
// visitor), so it is fine in the browser bundle. Unset turns Google
// sign-in off and hides its button.
export const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID || ''
export const googleSignInEnabled = Boolean(GOOGLE_CLIENT_ID)
