import { Link } from 'react-router-dom'

import { useAuth } from '../auth/useAuth'
import { DashboardPreview } from '../components/landing/DashboardPreview'
import {
  BudgetIcon,
  CategoryIcon,
  CheckIcon,
  DashboardIcon,
  GoalIcon,
  TrackingIcon,
} from '../components/landing/icons'
import { LandingFooter } from '../components/landing/LandingFooter'
import { LandingNav } from '../components/landing/LandingNav'
import '../components/landing/landing.css'

// Every claim here describes something the app does today.
const FEATURES = [
  {
    icon: TrackingIcon,
    title: 'Income and expense tracking',
    text: 'Record money coming in and going out, each with a date, amount and category. Filter the list by type, category or date range.',
  },
  {
    icon: CategoryIcon,
    title: 'Category management',
    text: 'Create your own income and expense categories, such as Salary, Rent or Groceries, so every transaction has a clear place.',
  },
  {
    icon: BudgetIcon,
    title: 'Budget management',
    text: 'Set a monthly limit for any expense category. FlowPay shows what you have spent, what is left, and flags budgets that are nearly used or over.',
  },
  {
    icon: DashboardIcon,
    title: 'Financial dashboard',
    text: 'See income, expenses and net for any month or for all time, with spending broken down by category and your latest transactions.',
  },
]

const BENEFITS = [
  {
    title: 'Understand where your money goes',
    text: 'Spending by category shows, at a glance, which parts of your life take the biggest share.',
  },
  {
    title: 'Keep track of your spending',
    text: 'Every transaction sits in one list you can filter by type, category and date, so nothing gets lost between pay days.',
  },
  {
    title: 'Stay within your budgets',
    text: 'Clear progress bars warn you at 80% of a limit and tell you when you have gone over, before the month is out.',
  },
  {
    title: 'Make more informed decisions',
    text: 'Compare what came in with what went out each month, and track savings goals as you work towards them.',
  },
]

export function LandingPage() {
  const { status } = useAuth()
  const authenticated = status === 'authenticated'

  return (
    <div className="lp">
      <LandingNav authenticated={authenticated} />

      <main>
        {/* Hero */}
        <section id="top" className="lp-hero" aria-labelledby="lp-hero-title">
          <div className="lp-container lp-hero-grid">
            <div className="lp-hero-copy">
              <p className="lp-eyebrow">Personal finance, made clear</p>
              <h1 id="lp-hero-title">See where your money goes. Decide where it goes next.</h1>
              <p className="lp-lead">
                FlowPay brings your income, expenses and monthly budgets together in one clear dashboard, so
                you always know what came in, what went out and how much is left.
              </p>
              <div className="lp-hero-actions">
                {authenticated ? (
                  <Link to="/dashboard" className="lp-btn lp-btn-primary lp-btn-lg">
                    Go to your dashboard
                  </Link>
                ) : (
                  <>
                    <Link to="/register" className="lp-btn lp-btn-primary lp-btn-lg">
                      Get started
                    </Link>
                    <Link to="/login" className="lp-btn lp-btn-secondary lp-btn-lg">
                      Log in
                    </Link>
                  </>
                )}
              </div>
              <p className="lp-hero-note">You record your own transactions. No bank connection needed.</p>
            </div>
            <DashboardPreview />
          </div>
        </section>

        {/* Features */}
        <section id="features" className="lp-section" aria-labelledby="lp-features-title">
          <div className="lp-container">
            <div className="lp-section-head">
              <p className="lp-eyebrow">Features</p>
              <h2 id="lp-features-title">Everything you need to manage everyday money</h2>
              <p className="lp-section-intro">
                Four building blocks that work together: what you spend is grouped by category, measured
                against your budgets and summed up on your dashboard.
              </p>
            </div>
            <ul className="lp-feature-grid">
              {FEATURES.map(({ icon: Icon, title, text }) => (
                <li key={title} className="lp-feature-card">
                  <span className="lp-feature-icon">
                    <Icon />
                  </span>
                  <h3>{title}</h3>
                  <p>{text}</p>
                </li>
              ))}
            </ul>
            <p className="lp-feature-extra">
              <span className="lp-feature-extra-icon">
                <GoalIcon />
              </span>
              <span>
                Also included: <strong>savings goals</strong>, with deposits, withdrawals and progress towards
                each target.
              </span>
            </p>
          </div>
        </section>

        {/* Benefits */}
        <section id="about" className="lp-section lp-section-alt" aria-labelledby="lp-about-title">
          <div className="lp-container lp-benefits">
            <div className="lp-section-head lp-benefits-head">
              <p className="lp-eyebrow">Why FlowPay</p>
              <h2 id="lp-about-title">Built to help you understand your money, not just record it</h2>
              <p className="lp-section-intro">
                Tracking is only useful if it changes what you do next. FlowPay turns your transactions into
                answers you can act on.
              </p>
            </div>
            <ul className="lp-benefit-list">
              {BENEFITS.map((benefit) => (
                <li key={benefit.title} className="lp-benefit">
                  <span className="lp-benefit-icon">
                    <CheckIcon />
                  </span>
                  <div>
                    <h3>{benefit.title}</h3>
                    <p>{benefit.text}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Final call to action */}
        <section className="lp-cta" aria-labelledby="lp-cta-title">
          <div className="lp-container lp-cta-inner">
            <h2 id="lp-cta-title">Take control of your finances</h2>
            <p>
              {authenticated
                ? 'Your dashboard is ready. Pick up where you left off.'
                : 'Create an account and record your first transaction today.'}
            </p>
            {authenticated ? (
              <Link to="/dashboard" className="lp-btn lp-btn-light lp-btn-lg">
                Open dashboard
              </Link>
            ) : (
              <Link to="/register" className="lp-btn lp-btn-light lp-btn-lg">
                Create your account
              </Link>
            )}
          </div>
        </section>
      </main>

      <LandingFooter authenticated={authenticated} />
    </div>
  )
}
