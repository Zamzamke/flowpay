import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { tokens } from './api/tokens'
import App from './App'
import { AuthProvider } from './auth/AuthContext'
import { installFakeServer } from './test/fakeServer'

// Turn Google sign-in on, as if VITE_GOOGLE_CLIENT_ID were set.
vi.mock('./auth/google', () => ({
  GOOGLE_CLIENT_ID: 'test-client-id',
  googleSignInEnabled: true,
}))

const PROFILE = { id: 1, username: 'carol', email: 'carol@example.com', first_name: 'Carol' }

// A stand-in for Google's library: its button hands back a fake ID token.
function installFakeGoogle() {
  const google = { options: null }
  window.google = {
    accounts: {
      id: {
        initialize: (options) => {
          google.options = options
        },
        renderButton: (container, { text }) => {
          const button = document.createElement('button')
          button.type = 'button'
          button.textContent = text === 'signup_with' ? 'Sign up with Google' : 'Sign in with Google'
          button.onclick = () => google.options.callback({ credential: 'GOOGLE-ID-TOKEN' })
          container.replaceChildren(button)
        },
      },
    },
  }
  return google
}

function renderApp(path) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <App />
      </AuthProvider>
    </MemoryRouter>,
  )
}

describe('sign in with Google', () => {
  let google

  beforeEach(() => {
    tokens.clear()
    google = installFakeGoogle()
  })

  afterEach(() => {
    delete window.google
  })

  it('logs in from the login page and lands on the dashboard', async () => {
    const calls = installFakeServer({
      'POST /auth/google/': () => [200, { access: 'A1', refresh: 'R1', created: false }],
      'GET /auth/profile/': () => [200, PROFILE],
    })
    renderApp('/login')
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Sign in with Google' }))

    expect(await screen.findByRole('heading', { name: 'Dashboard' })).toBeInTheDocument()
    expect(google.options.client_id).toBe('test-client-id')
    expect(calls.find((c) => c.key === 'POST /auth/google/').data).toEqual({
      credential: 'GOOGLE-ID-TOKEN',
    })
    expect(tokens.getRefresh()).toBe('R1')
  })

  it('signs up from the register page', async () => {
    installFakeServer({
      'POST /auth/google/': () => [201, { access: 'A1', refresh: 'R1', created: true }],
      'GET /auth/profile/': () => [200, PROFILE],
    })
    renderApp('/register')
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Sign up with Google' }))
    expect(await screen.findByRole('heading', { name: 'Dashboard' })).toBeInTheDocument()
  })

  it("shows the server's message when Google sign-in is refused", async () => {
    installFakeServer({
      'POST /auth/google/': () => [
        409,
        { detail: 'An account with this email already exists. Log in with your username and password.' },
      ],
    })
    renderApp('/login')
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Sign in with Google' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'An account with this email already exists.',
    )
    expect(tokens.getRefresh()).toBeFalsy()
  })
})
