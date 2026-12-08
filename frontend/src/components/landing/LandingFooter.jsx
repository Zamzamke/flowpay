import { Link } from 'react-router-dom'

import { Logo } from '../Logo'
import { SECTION_LINKS } from './sections'

// Worked out once when the app loads, not on every render.
const YEAR = new Date().getFullYear()

export function LandingFooter({ authenticated }) {
  return (
    <footer className="lp-footer">
      <div className="lp-container lp-footer-grid">
        <div className="lp-footer-brand">
          <Logo />
          <p>
            A personal finance tracker for recording income and expenses, setting monthly budgets and
            seeing where your money goes.
          </p>
        </div>

        <nav className="lp-footer-col" aria-label="Footer: product">
          <h2>Product</h2>
          <ul>
            {SECTION_LINKS.map((link) => (
              <li key={link.href}>
                <a href={link.href}>{link.label}</a>
              </li>
            ))}
          </ul>
        </nav>

        <nav className="lp-footer-col" aria-label="Footer: account">
          <h2>Account</h2>
          <ul>
            {authenticated ? (
              <li>
                <Link to="/dashboard">Dashboard</Link>
              </li>
            ) : (
              <>
                <li>
                  <Link to="/login">Log in</Link>
                </li>
                <li>
                  <Link to="/register">Sign up</Link>
                </li>
              </>
            )}
          </ul>
        </nav>
      </div>
      <div className="lp-container lp-footer-bottom">
        <p>© {YEAR} FlowPay. All rights reserved.</p>
      </div>
    </footer>
  )
}
