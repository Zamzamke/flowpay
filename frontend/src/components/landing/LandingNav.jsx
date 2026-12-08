import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'

import { Logo } from '../Logo'
import { MenuIcon } from './icons'
import { SECTION_LINKS } from './sections'

// Log in / Sign up for visitors, or a way back into the app for someone
// who is already logged in.
export function AuthActions({ authenticated, onNavigate }) {
  if (authenticated) {
    return (
      <Link to="/dashboard" className="lp-btn lp-btn-primary" onClick={onNavigate}>
        Open dashboard
      </Link>
    )
  }
  return (
    <>
      <Link to="/login" className="lp-btn lp-btn-ghost" onClick={onNavigate}>
        Log in
      </Link>
      <Link to="/register" className="lp-btn lp-btn-primary" onClick={onNavigate}>
        Sign up
      </Link>
    </>
  )
}

// The landing page's top bar. On narrow screens the links and buttons fold
// into a menu opened by a button; on wider screens they sit in one row.
export function LandingNav({ authenticated }) {
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)

  // Escape closes the open menu.
  useEffect(() => {
    if (!open) return undefined
    function onKeyDown(event) {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [open])

  return (
    <header className="lp-header">
      <div className="lp-container lp-header-inner">
        <Link to="/" className="lp-brand" aria-label="FlowPay home" onClick={close}>
          <Logo />
        </Link>

        <button
          type="button"
          className="lp-menu-button"
          aria-expanded={open}
          aria-controls="lp-menu"
          aria-label={open ? 'Close menu' : 'Open menu'}
          onClick={() => setOpen(!open)}
        >
          <MenuIcon open={open} />
        </button>

        <nav id="lp-menu" className={`lp-nav${open ? ' is-open' : ''}`} aria-label="Main">
          <ul className="lp-nav-links">
            {SECTION_LINKS.map((link) => (
              <li key={link.href}>
                <a href={link.href} onClick={close}>
                  {link.label}
                </a>
              </li>
            ))}
          </ul>
          <div className="lp-nav-actions">
            <AuthActions authenticated={authenticated} onNavigate={close} />
          </div>
        </nav>
      </div>
    </header>
  )
}
