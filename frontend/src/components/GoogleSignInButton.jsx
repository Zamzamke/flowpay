import { useEffect, useRef, useState } from 'react'

import { GOOGLE_CLIENT_ID as CLIENT_ID } from '../auth/google'

const SCRIPT_SRC = 'https://accounts.google.com/gsi/client'

let scriptPromise = null

// Load Google's sign-in library once, however many buttons ask for it.
function loadGoogleScript() {
  if (window.google?.accounts?.id) return Promise.resolve()
  if (!scriptPromise) {
    scriptPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script')
      script.src = SCRIPT_SRC
      script.async = true
      script.onload = () => resolve()
      script.onerror = () => {
        scriptPromise = null
        reject(new Error('Could not load Google sign-in'))
      }
      document.head.appendChild(script)
    })
  }
  return scriptPromise
}

// Google's own "Sign in with Google" button. When the user picks an account,
// onCredential gets Google's ID token, for the backend to check.
//
// text is 'signin_with' or 'signup_with'.
export function GoogleSignInButton({ onCredential, onError, text = 'signin_with' }) {
  const container = useRef(null)
  // Google keeps the callback from initialize(); a ref lets it call the
  // latest onCredential without initializing again on every render.
  const callback = useRef(onCredential)
  const errorCallback = useRef(onError)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    callback.current = onCredential
    errorCallback.current = onError
  }, [onCredential, onError])

  useEffect(() => {
    if (!CLIENT_ID) return
    let cancelled = false
    loadGoogleScript()
      .then(() => {
        if (cancelled || !container.current) return
        window.google.accounts.id.initialize({
          client_id: CLIENT_ID,
          callback: (response) => callback.current(response.credential),
        })
        window.google.accounts.id.renderButton(container.current, {
          type: 'standard',
          theme: 'outline',
          size: 'large',
          shape: 'rectangular',
          text,
          width: container.current.offsetWidth || 336,
        })
      })
      .catch(() => {
        if (cancelled) return
        setFailed(true)
        errorCallback.current?.('Google sign-in is unavailable right now.')
      })
    return () => {
      cancelled = true
    }
  }, [text])

  if (!CLIENT_ID || failed) return null
  return <div ref={container} className="google-button" />
}
