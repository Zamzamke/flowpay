import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'

import { googleSignInEnabled } from '../auth/google'
import { useAuth } from '../auth/useAuth'
import { FormField } from '../components/FormField'
import { GoogleSignInButton } from '../components/GoogleSignInButton'
import { Logo } from '../components/Logo'
import { parseApiError } from '../utils/errors'

export function LoginPage() {
  const { login, loginWithGoogle } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [form, setForm] = useState({ username: '', password: '' })
  const [error, setError] = useState(null)
  const [submitting, setSubmitting] = useState(false)

  function setGoogleError(message) {
    setError(message)
  }

  async function handleGoogle(credential) {
    setSubmitting(true)
    setError(null)
    try {
      await loginWithGoogle(credential)
      navigate(location.state?.from?.pathname || '/dashboard', { replace: true })
    } catch (err) {
      setError(parseApiError(err, 'Could not sign in with Google. Please try again.').form)
      setSubmitting(false)
    }
  }

  function handleChange(event) {
    setForm({ ...form, [event.target.name]: event.target.value })
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setSubmitting(true)
    setError(null)
    try {
      await login(form.username, form.password)
      // Go back to the page that sent the user here, or the dashboard.
      navigate(location.state?.from?.pathname || '/dashboard', { replace: true })
    } catch (err) {
      // 401 means wrong username or password; show one generic message so
      // the form doesn't reveal which of the two was wrong.
      setError(
        err.response?.status === 401
          ? 'Incorrect username or password.'
          : parseApiError(err).form || 'Could not log in. Please try again.',
      )
      setSubmitting(false)
    }
  }

  return (
    <div className="auth-page">
      <Link to="/" className="auth-home" aria-label="FlowPay home">
        <Logo />
      </Link>
      <form className="card auth-card" onSubmit={handleSubmit} noValidate>
        <h1>Log in to FlowPay</h1>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        {googleSignInEnabled && (
          <>
            <GoogleSignInButton text="signin_with" onCredential={handleGoogle} onError={setGoogleError} />
            <p className="auth-divider">
              <span>or</span>
            </p>
          </>
        )}
        <FormField
          label="Username"
          name="username"
          autoComplete="username"
          value={form.username}
          onChange={handleChange}
          required
        />
        <FormField
          label="Password"
          name="password"
          type="password"
          autoComplete="current-password"
          value={form.password}
          onChange={handleChange}
          required
        />
        <button type="submit" disabled={submitting || !form.username || !form.password}>
          {submitting ? 'Logging in…' : 'Log in'}
        </button>
        <p className="auth-switch">
          New to FlowPay? <Link to="/register">Create an account</Link>
        </p>
      </form>
    </div>
  )
}
