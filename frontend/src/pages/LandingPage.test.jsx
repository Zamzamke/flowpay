import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'

import { AuthContext } from '../auth/context'
import { LandingPage } from './LandingPage'

function renderLanding(status = 'anonymous') {
  return render(
    <MemoryRouter>
      <AuthContext.Provider value={{ status, user: null }}>
        <LandingPage />
      </AuthContext.Provider>
    </MemoryRouter>,
  )
}

const hrefs = (name) => screen.getAllByRole('link', { name }).map((a) => a.getAttribute('href'))

describe('LandingPage', () => {
  it('has every section, each with a heading', () => {
    renderLanding()
    for (const name of [
      'See where your money goes. Decide where it goes next.',
      'Everything you need to manage everyday money',
      'Built to help you understand your money, not just record it',
      'Take control of your finances',
    ]) {
      expect(screen.getByRole('heading', { name })).toBeInTheDocument()
    }
    expect(screen.getByRole('banner')).toBeInTheDocument()
    expect(screen.getByRole('contentinfo')).toHaveTextContent(`© ${new Date().getFullYear()} FlowPay`)
  })

  it('points sign-up buttons to /register and log-in buttons to /login', () => {
    renderLanding()
    expect(hrefs('Sign up').every((h) => h === '/register')).toBe(true)
    expect(hrefs('Get started')).toEqual(['/register'])
    expect(hrefs('Create your account')).toEqual(['/register'])
    expect(hrefs('Log in').every((h) => h === '/login')).toBe(true)
    expect(screen.queryByRole('link', { name: 'Open dashboard' })).not.toBeInTheDocument()
  })

  it('links in-page navigation to sections that exist', () => {
    const { container } = renderLanding()
    const nav = screen.getByRole('navigation', { name: 'Main' })
    for (const link of within(nav).getAllByRole('link').filter((a) => a.getAttribute('href').startsWith('#'))) {
      const id = link.getAttribute('href').slice(1)
      expect(container.querySelector(`#${id}`), `section #${id}`).not.toBeNull()
    }
  })

  it('lists the four main features', () => {
    renderLanding()
    const features = screen.getByRole('region', { name: 'Everything you need to manage everyday money' })
    expect(within(features).getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual([
      'Income and expense tracking',
      'Category management',
      'Budget management',
      'Financial dashboard',
    ])
  })

  it('shows the dashboard preview as one labelled picture of sample data', () => {
    renderLanding()
    const preview = screen.getByRole('figure', { name: 'Preview of the FlowPay dashboard with sample data' })
    expect(within(preview).getByText('Sample data')).toBeInTheDocument()
    // The preview's insides are inert: nothing in it can take keyboard focus.
    expect(preview.querySelector('[inert]')).not.toBeNull()
  })

  it('opens and closes the mobile menu', async () => {
    renderLanding()
    const user = userEvent.setup()
    const toggle = screen.getByRole('button', { name: 'Open menu' })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')

    await user.click(toggle)
    expect(screen.getByRole('button', { name: 'Close menu' })).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('navigation', { name: 'Main' })).toHaveClass('is-open')

    await user.keyboard('{Escape}')
    expect(screen.getByRole('button', { name: 'Open menu' })).toHaveAttribute('aria-expanded', 'false')

    // Choosing a link also closes it.
    await user.click(screen.getByRole('button', { name: 'Open menu' }))
    await user.click(within(screen.getByRole('navigation', { name: 'Main' })).getByRole('link', { name: 'Features' }))
    expect(screen.getByRole('navigation', { name: 'Main' })).not.toHaveClass('is-open')
  })

  it('offers the dashboard instead of log in and sign up to a logged-in user', () => {
    renderLanding('authenticated')
    expect(hrefs('Open dashboard').every((h) => h === '/dashboard')).toBe(true)
    expect(hrefs('Go to your dashboard')).toEqual(['/dashboard'])
    expect(screen.queryByRole('link', { name: 'Sign up' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Log in' })).not.toBeInTheDocument()
  })
})
