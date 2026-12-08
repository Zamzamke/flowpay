import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'

import { tokens } from './api/tokens'
import App from './App'
import { AuthProvider } from './auth/AuthContext'
import { installFakeServer } from './test/fakeServer'

const PROFILE = { id: 1, username: 'alice', email: 'alice@example.com', first_name: '' }

function renderApp(path = '/') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <App />
      </AuthProvider>
    </MemoryRouter>,
  )
}

describe('authentication flow', () => {
  beforeEach(() => tokens.clear())

  it('shows the public landing page at / without logging in', async () => {
    const calls = installFakeServer({})
    renderApp('/')
    expect(
      await screen.findByRole('heading', { name: 'See where your money goes. Decide where it goes next.' }),
    ).toBeInTheDocument()
    // No stored session, so no API call is needed to show it.
    expect(calls).toHaveLength(0)
  })

  it('sends anonymous visitors from the dashboard to the login page', async () => {
    installFakeServer({})
    renderApp('/dashboard')
    expect(await screen.findByRole('heading', { name: 'Log in to FlowPay' })).toBeInTheDocument()
  })

  it('keeps every app page protected', async () => {
    for (const path of ['/transactions', '/categories', '/budgets', '/goals']) {
      installFakeServer({})
      const { unmount } = renderApp(path)
      expect(await screen.findByRole('heading', { name: 'Log in to FlowPay' })).toBeInTheDocument()
      unmount()
    }
  })

  it('goes from the landing page to registration and login', async () => {
    installFakeServer({})
    renderApp('/')
    const user = userEvent.setup()
    await user.click((await screen.findAllByRole('link', { name: 'Get started' }))[0])
    expect(await screen.findByRole('button', { name: 'Create account' })).toBeInTheDocument()

    await user.click(screen.getByRole('link', { name: 'FlowPay home' }))
    await user.click((await screen.findAllByRole('link', { name: 'Log in' }))[0])
    expect(await screen.findByRole('heading', { name: 'Log in to FlowPay' })).toBeInTheDocument()
  })

  it('lands on the dashboard after logging in from the login page', async () => {
    installFakeServer({
      'POST /auth/token/': () => [200, { access: 'A1', refresh: 'R1' }],
      'GET /auth/profile/': () => [200, PROFILE],
    })
    renderApp('/login')
    const user = userEvent.setup()
    await user.type(await screen.findByLabelText('Username'), 'alice')
    await user.type(screen.getByLabelText('Password'), 'secret')
    await user.click(screen.getByRole('button', { name: 'Log in' }))
    expect(await screen.findByRole('heading', { name: 'Dashboard' })).toBeInTheDocument()
  })

  it('offers logged-in users their dashboard on the landing page', async () => {
    installFakeServer({
      'POST /auth/token/refresh/': () => [200, { access: 'A2', refresh: 'R2' }],
      'GET /auth/profile/': () => [200, PROFILE],
    })
    tokens.set({ refresh: 'R1' })
    renderApp('/')
    const user = userEvent.setup()
    await user.click((await screen.findAllByRole('link', { name: 'Open dashboard' }))[0])
    expect(await screen.findByRole('heading', { name: 'Dashboard' })).toBeInTheDocument()
  })

  it('sends logged-in users away from the login page to the dashboard', async () => {
    installFakeServer({
      'POST /auth/token/refresh/': () => [200, { access: 'A2', refresh: 'R2' }],
      'GET /auth/profile/': () => [200, PROFILE],
    })
    tokens.set({ refresh: 'R1' })
    renderApp('/login')
    expect(await screen.findByRole('heading', { name: 'Dashboard' })).toBeInTheDocument()
  })

  it('logs in and returns to the protected page that was asked for', async () => {
    const calls = installFakeServer({
      'POST /auth/token/': () => [200, { access: 'A1', refresh: 'R1' }],
      'GET /auth/profile/': () => [200, PROFILE],
    })
    renderApp('/dashboard')
    const user = userEvent.setup()
    await user.type(await screen.findByLabelText('Username'), 'alice')
    await user.type(screen.getByLabelText('Password'), 'secret')
    await user.click(screen.getByRole('button', { name: 'Log in' }))

    expect(await screen.findByRole('heading', { name: 'Dashboard' })).toBeInTheDocument()
    expect(calls[0].data).toEqual({ username: 'alice', password: 'secret' })
    expect(tokens.getRefresh()).toBe('R1')
  })

  it('shows a generic message for wrong credentials', async () => {
    installFakeServer({ 'POST /auth/token/': () => [401, { detail: 'No active account found' }] })
    renderApp('/login')
    const user = userEvent.setup()
    await user.type(await screen.findByLabelText('Username'), 'alice')
    await user.type(screen.getByLabelText('Password'), 'wrong')
    await user.click(screen.getByRole('button', { name: 'Log in' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Incorrect username or password.')
  })

  it('restores the session from a stored refresh token', async () => {
    installFakeServer({
      'POST /auth/token/refresh/': () => [200, { access: 'A2', refresh: 'R2' }],
      'GET /auth/profile/': () => [200, PROFILE],
    })
    tokens.set({ refresh: 'R1' })
    renderApp('/dashboard')
    expect(await screen.findByRole('heading', { name: 'Dashboard' })).toBeInTheDocument()
  })

  it('shows field errors from registration', async () => {
    installFakeServer({
      'POST /auth/register/': () => [400, {
        email: ['A user with this email already exists.'],
        password: ['This password is too common.'],
      }],
    })
    renderApp('/register')
    const user = userEvent.setup()
    await user.type(await screen.findByLabelText('Username'), 'alice')
    await user.type(screen.getByLabelText('Email'), 'alice@example.com')
    await user.type(screen.getByLabelText('Password'), 'password')
    await user.type(screen.getByLabelText('Confirm password'), 'password')
    await user.click(screen.getByRole('button', { name: 'Create account' }))

    expect(await screen.findByText('A user with this email already exists.')).toBeInTheDocument()
    expect(screen.getByText('This password is too common.')).toBeInTheDocument()
  })

  it('checks that the two passwords match before calling the API', async () => {
    const calls = installFakeServer({})
    renderApp('/register')
    const user = userEvent.setup()
    await user.type(await screen.findByLabelText('Password'), 'one-password')
    await user.type(screen.getByLabelText('Confirm password'), 'another-password')
    await user.click(screen.getByRole('button', { name: 'Create account' }))
    expect(await screen.findByText('Passwords do not match.')).toBeInTheDocument()
    expect(calls).toHaveLength(0)
  })

  it('logs out, blacklisting the refresh token', async () => {
    const calls = installFakeServer({
      'POST /auth/token/refresh/': () => [200, { access: 'A2', refresh: 'R2' }],
      'GET /auth/profile/': () => [200, PROFILE],
      'POST /auth/logout/': () => [200, {}],
    })
    tokens.set({ refresh: 'R1' })
    renderApp('/dashboard')
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Log out' }))

    expect(await screen.findByRole('heading', { name: 'Log in to FlowPay' })).toBeInTheDocument()
    expect(calls.find((c) => c.key === 'POST /auth/logout/').data).toEqual({ refresh: 'R2' })
    expect(tokens.getRefresh()).toBeNull()
  })
})
