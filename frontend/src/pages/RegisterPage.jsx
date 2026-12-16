import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'

import { googleSignInEnabled } from '../auth/google'
import { useAuth } from '../auth/useAuth'
import { FormField } from '../components/FormField'
import { GoogleSignInButton } from '../components/GoogleSignInButton'
import { Logo } from '../components/Logo'
import { parseApiError } from '../utils/errors'

const EMPTY = { username: '', email: '', password: '', confirmPassword: '' }

export function RegisterPage() {
  const { register, loginWithGoogle } = useAuth()
  const navigate = useNavigate()
  const [form, setForm] = useState(EMPTY)
  const [errors, setErrors] = useState({ form: null, fields: {} })
  const [submitting, setSubmitting] = useState(false)

  function setGoogleError(message) {
    setErrors({ form: message, fields: {} })
  }

  // Google sign-up needs no username or password: the server makes them.
  async function handleGoogle(credential) {
    setSubmitting(true)
    setErrors({ form: null, fields: {} })
    try {
      await loginWithGoogle(credential)
      navigate('/dashboard', { replace: true })
    } catch (err) {
      setErrors({
        form: parseApiError(err, 'Could not sign up with Google. Please try again.').form,
        fields: {},
      })
      setSubmitting(false)
    }
  }

  function handleChange(event) {
    setForm({ ...form, [event.target.name]: event.target.value })
  }

  async function handleSubmit(event) {
    event.preventDefault()
    // Only a convenience check: the backend enforces the real password rules.
    if (form.password !== form.confirmPassword) {
      setErrors({ form: null, fields: { confirmPassword: 'Passwords do not match.' } })
      return
    }
    setSubmitting(true)
    setErrors({ form: null, fields: {} })
    try {
      await register({ username: form.username, email: form.email, password: form.password })
      navigate('/dashboard', { replace: true })
    } catch (err) {
      setErrors(parseApiError(err, 'Could not create your account. Please try again.'))
      setSubmitting(false)
    }
  }

  const { fields } = errors
  return (
    <div className="auth-page">
      <Link to="/" className="auth-home" aria-label="FlowPay home">
        <Logo />
      </Link>
      <form className="card auth-card" onSubmit={handleSubmit} noValidate>
        <h1>Create your account</h1>
        {errors.form && (
          <p className="form-error" role="alert">
            {errors.form}
          </p>
        )}
        {googleSignInEnabled && (
          <>
            <GoogleSignInButton text="signup_with" onCredential={handleGoogle} onError={setGoogleError} />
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
          error={fields.username}
          required
        />
        <FormField
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
          value={form.email}
          onChange={handleChange}
          error={fields.email}
          required
        />
        <FormField
          label="Password"
          name="password"
          type="password"
          autoComplete="new-password"
          value={form.password}
          onChange={handleChange}
          error={fields.password}
          required
        />
        <FormField
          label="Confirm password"
          name="confirmPassword"
          type="password"
          autoComplete="new-password"
          value={form.confirmPassword}
          onChange={handleChange}
          error={fields.confirmPassword}
          required
        />
        <button type="submit" disabled={submitting}>
          {submitting ? 'Creating account…' : 'Create account'}
        </button>
        <p className="auth-switch">
          Already have an account? <Link to="/login">Log in</Link>
        </p>
      </form>
    </div>
  )
}
