import { beforeEach, describe, expect, it, vi } from 'vitest'

import { installFakeServer } from '../test/fakeServer'
import { api, setSessionExpiredHandler } from './client'
import { tokens } from './tokens'

const PROFILE = { id: 1, username: 'alice' }

// Profile succeeds only with the given access token.
function profileRequiring(validToken) {
  return (config) =>
    config.headers.Authorization === `Bearer ${validToken}`
      ? [200, PROFILE]
      : [401, { detail: 'Token is invalid or expired' }]
}

describe('api client token handling', () => {
  beforeEach(() => {
    tokens.clear()
    setSessionExpiredHandler(() => {})
  })

  it('sends the access token', async () => {
    const calls = installFakeServer({ 'GET /auth/profile/': profileRequiring('A1') })
    tokens.set({ access: 'A1', refresh: 'R1' })
    await api.get('/auth/profile/')
    expect(calls[0].headers.Authorization).toBe('Bearer A1')
  })

  it('refreshes once on 401, stores the rotated tokens and retries', async () => {
    const calls = installFakeServer({
      'GET /auth/profile/': profileRequiring('A2'),
      'POST /auth/token/refresh/': () => [200, { access: 'A2', refresh: 'R2' }],
    })
    tokens.set({ access: 'expired', refresh: 'R1' })

    const { data } = await api.get('/auth/profile/')

    expect(data).toEqual(PROFILE)
    expect(calls.map((c) => c.key)).toEqual([
      'GET /auth/profile/',
      'POST /auth/token/refresh/',
      'GET /auth/profile/',
    ])
    expect(calls[1].data).toEqual({ refresh: 'R1' })
    expect(tokens.getAccess()).toBe('A2')
    expect(tokens.getRefresh()).toBe('R2')
  })

  it('shares one refresh between simultaneous 401s', async () => {
    const calls = installFakeServer({
      'GET /auth/profile/': profileRequiring('A2'),
      'POST /auth/token/refresh/': () => [200, { access: 'A2', refresh: 'R2' }],
    })
    tokens.set({ access: 'expired', refresh: 'R1' })

    await Promise.all([api.get('/auth/profile/'), api.get('/auth/profile/'), api.get('/auth/profile/')])

    // With rotation, a second refresh using R1 would be rejected by the
    // backend and log the user out, so there must be exactly one.
    expect(calls.filter((c) => c.key === 'POST /auth/token/refresh/')).toHaveLength(1)
  })

  it('ends the session when the refresh token is rejected', async () => {
    installFakeServer({
      'GET /auth/profile/': profileRequiring('never'),
      'POST /auth/token/refresh/': () => [401, { detail: 'Token is blacklisted' }],
    })
    const expired = vi.fn()
    setSessionExpiredHandler(expired)
    tokens.set({ access: 'expired', refresh: 'R1' })

    await expect(api.get('/auth/profile/')).rejects.toMatchObject({ response: { status: 401 } })
    expect(expired).toHaveBeenCalledOnce()
    expect(tokens.getAccess()).toBeNull()
    expect(tokens.getRefresh()).toBeNull()
  })

  it('does not retry forever if the new token is also rejected', async () => {
    const calls = installFakeServer({
      'GET /auth/profile/': profileRequiring('never'),
      'POST /auth/token/refresh/': () => [200, { access: 'A2', refresh: 'R2' }],
    })
    tokens.set({ access: 'expired', refresh: 'R1' })
    await expect(api.get('/auth/profile/')).rejects.toBeTruthy()
    expect(calls.filter((c) => c.key === 'GET /auth/profile/')).toHaveLength(2)
  })

  it('never refreshes for a failed login', async () => {
    const calls = installFakeServer({
      'POST /auth/token/': () => [401, { detail: 'No active account found' }],
    })
    tokens.set({ refresh: 'R1' })
    await expect(api.post('/auth/token/', {})).rejects.toBeTruthy()
    expect(calls.map((c) => c.key)).toEqual(['POST /auth/token/'])
  })
})
