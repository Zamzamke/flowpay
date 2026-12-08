import { todayISO } from '../utils/date'
import { formatDate, formatMoney } from '../utils/format'

// Progress towards a savings goal.
//
// Blue while saving; green with a ✓ and "Goal reached" once complete; a
// yellow ! and "Target date passed" if the date went by first. Colour is
// never the only signal: each state also has an icon and a label.
export function GoalMeter({ goal }) {
  const percent = goal.percent_complete
  const overdue = !goal.is_complete && goal.target_date && goal.target_date < todayISO()
  const state = goal.is_complete ? 'complete' : overdue ? 'warning' : 'saving'

  let status
  if (goal.is_complete) {
    status = { icon: '✓', text: 'Goal reached' }
  } else if (overdue) {
    status = { icon: '!', text: `Target date passed · ${formatMoney(goal.remaining_amount)} to go` }
  } else {
    const by = goal.target_date ? ` by ${formatDate(goal.target_date)}` : ''
    status = { icon: null, text: `${formatMoney(goal.remaining_amount)} to go${by}` }
  }

  return (
    <div className={`meter is-${state}`}>
      <div
        className="meter-track"
        role="meter"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.min(percent, 100)}
        aria-valuetext={`${percent}% saved. ${status.text}.`}
        aria-label={`${goal.name} progress`}
      >
        <div className="meter-fill" style={{ width: `${Math.min(percent, 100)}%` }} />
      </div>
      <div className="meter-figures">
        <span>
          <strong>{formatMoney(goal.saved_amount)}</strong> of {formatMoney(goal.target_amount)} ({percent}%)
        </span>
        <span className="meter-status">
          {status.icon && (
            <span className="meter-status-icon" aria-hidden="true">
              {status.icon}
            </span>
          )}
          {status.text}
        </span>
      </div>
    </div>
  )
}
