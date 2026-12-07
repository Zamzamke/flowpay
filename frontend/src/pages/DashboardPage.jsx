import { isCancel } from 'axios'
import { useEffect, useState } from 'react'

import { getDashboard } from '../api/dashboard'
import { CategoryBars } from '../components/CategoryBars'
import { StatTile } from '../components/StatTile'
import { TransactionList } from '../components/TransactionList'
import { formatMoney } from '../utils/format'
import { currentMonth, monthLabel, shiftMonth } from '../utils/month'

export function DashboardPage() {
  const thisMonth = currentMonth()
  // 'YYYY-MM' for one month, or null for all time.
  const [month, setMonth] = useState(thisMonth)
  const [reloadKey, setReloadKey] = useState(0)
  // The last finished request: which request it was, and its outcome.
  const [result, setResult] = useState({ key: null, status: null, data: null })

  // Identifies the request the page currently wants.
  const requestKey = `${month ?? 'all'}#${reloadKey}`

  useEffect(() => {
    // Cancel the request if the month changes before it finishes, so an
    // older response can never overwrite a newer one.
    const controller = new AbortController()
    getDashboard(month, { signal: controller.signal })
      .then((data) => setResult({ key: requestKey, status: 'ready', data }))
      .catch((error) => {
        if (!isCancel(error)) setResult({ key: requestKey, status: 'error', data: null })
      })
    return () => controller.abort()
  }, [month, requestKey])

  // Loading is derived: the last result belongs to an older request.
  // Its data stays on screen (dimmed) until the new data arrives.
  const status = result.key === requestKey ? result.status : 'loading'
  const { data } = result
  const periodLabel = month ? monthLabel(month) : 'All time'

  return (
    <section className="dashboard">
      <div className="page-header">
        <h1>Dashboard</h1>
        <div className="month-picker" role="group" aria-label="Period">
          <button
            type="button"
            className="button-secondary"
            onClick={() => setMonth(shiftMonth(month ?? thisMonth, -1))}
            aria-label="Previous month"
          >
            ‹
          </button>
          <span className="month-label" aria-live="polite">
            {periodLabel}
          </span>
          <button
            type="button"
            className="button-secondary"
            onClick={() => setMonth(shiftMonth(month, 1))}
            disabled={!month || month >= thisMonth}
            aria-label="Next month"
          >
            ›
          </button>
          <button
            type="button"
            className="button-secondary"
            aria-pressed={month === null}
            onClick={() => setMonth(month === null ? thisMonth : null)}
          >
            {month === null ? 'This month' : 'All time'}
          </button>
        </div>
      </div>

      {status === 'error' && (
        <div className="form-error" role="alert">
          Could not load your dashboard.{' '}
          <button type="button" className="button-link" onClick={() => setReloadKey((k) => k + 1)}>
            Try again
          </button>
        </div>
      )}

      {!data && status === 'loading' && <p className="page-status">Loading…</p>}

      {data && (
        <div className={status === 'loading' ? 'is-refreshing' : undefined} aria-busy={status === 'loading'}>
          <div className="stat-grid">
            <StatTile label="Income" value={formatMoney(data.total_income)} note={periodLabel} />
            <StatTile label="Expenses" value={formatMoney(data.total_expenses)} note={periodLabel} />
            <StatTile label="Net" value={formatMoney(data.net)} note={`${periodLabel} · income − expenses`} />
            <StatTile label="Balance" value={formatMoney(data.balance)} note="All time" />
          </div>

          <div className="dashboard-panels">
            <section className="card">
              <h2>Spending by category</h2>
              <p className="panel-subtitle">{periodLabel}</p>
              {data.spending_by_category.length > 0 ? (
                <CategoryBars rows={data.spending_by_category} total={data.total_expenses} />
              ) : (
                <p className="empty-state">No expenses in this period.</p>
              )}
            </section>

            <section className="card">
              <h2>Recent transactions</h2>
              <p className="panel-subtitle">Latest 5, all time</p>
              {data.recent_transactions.length > 0 ? (
                <TransactionList transactions={data.recent_transactions} />
              ) : (
                <p className="empty-state">No transactions yet.</p>
              )}
            </section>
          </div>
        </div>
      )}
    </section>
  )
}
