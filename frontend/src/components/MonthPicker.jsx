import { currentMonth, monthLabel, shiftMonth } from '../utils/month'

// Previous / next month controls with the month name in between.
//
// month: 'YYYY-MM', or null for "all time" (only when allowAllTime is set).
// maxMonth: the latest month "next" may reach; omit to allow any month.
export function MonthPicker({ month, onChange, maxMonth, allowAllTime = false }) {
  const thisMonth = currentMonth()
  const label = month ? monthLabel(month) : 'All time'

  let toggle = null
  if (allowAllTime) {
    toggle = (
      <button
        type="button"
        className="button-secondary"
        aria-pressed={month === null}
        onClick={() => onChange(month === null ? thisMonth : null)}
      >
        {month === null ? 'This month' : 'All time'}
      </button>
    )
  } else if (month !== thisMonth) {
    toggle = (
      <button type="button" className="button-secondary" onClick={() => onChange(thisMonth)}>
        This month
      </button>
    )
  }

  return (
    <div className="month-picker" role="group" aria-label="Period">
      <button
        type="button"
        className="button-secondary"
        onClick={() => onChange(shiftMonth(month ?? thisMonth, -1))}
        aria-label="Previous month"
      >
        ‹
      </button>
      <span className="month-label" aria-live="polite">
        {label}
      </span>
      <button
        type="button"
        className="button-secondary"
        onClick={() => onChange(shiftMonth(month, 1))}
        disabled={!month || (maxMonth !== undefined && month >= maxMonth)}
        aria-label="Next month"
      >
        ›
      </button>
      {toggle}
    </div>
  )
}
