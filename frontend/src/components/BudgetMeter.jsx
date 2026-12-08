import { formatMoney } from '../utils/format'

// At or above this share of the limit, a budget is "nearly used".
const WARNING_PERCENT = 80

function budgetStatus(budget) {
  if (budget.is_over_budget) return 'over'
  if (budget.percent_used >= WARNING_PERCENT) return 'warning'
  return 'ok'
}

// Text and icon for each status. Colour is never the only signal: every
// state also has an icon and a label.
const STATUS = {
  ok: { label: 'On track', icon: '✓' },
  warning: { label: 'Nearly used', icon: '!' },
  over: { label: 'Over budget', icon: '!' },
}

// A meter: how much of a budget's limit has been spent.
export function BudgetMeter({ budget }) {
  const status = budgetStatus(budget)
  const percent = budget.percent_used
  const width = Math.min(percent, 100)
  const { label, icon } = STATUS[status]
  // remaining is negative when overspent, e.g. "-30.00".
  const remainingText = budget.is_over_budget
    ? `Over by ${formatMoney(budget.remaining.replace(/^-/, ''))}`
    : `${formatMoney(budget.remaining)} left`

  return (
    <div className={`meter is-${status}`}>
      <div
        className="meter-track"
        role="meter"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.min(percent, 100)}
        aria-valuetext={`${percent}% used. ${remainingText}.`}
        aria-label={`${budget.category_name} budget`}
      >
        <div className="meter-fill" style={{ width: `${width}%` }} />
      </div>
      <div className="meter-figures">
        <span>
          <strong>{formatMoney(budget.spent)}</strong> of {formatMoney(budget.amount)}
        </span>
        <span className="meter-status">
          <span className="meter-status-icon" aria-hidden="true">
            {icon}
          </span>
          {label} · {remainingText}
        </span>
      </div>
    </div>
  )
}
