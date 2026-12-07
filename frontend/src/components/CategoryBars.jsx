import { useState } from 'react'

import { formatMoney } from '../utils/format'

// Ranked horizontal bars: one row per category, largest first (the API
// already sorts them), one colour, the amount at each bar's tip.
//
// Hover or keyboard focus on a row shows a tooltip with the amount and its
// share of total spending. Every amount is also printed beside its bar, so
// the tooltip adds detail but never hides anything.
export function CategoryBars({ rows, total }) {
  const [activeId, setActiveId] = useState(null)

  // Bar lengths are geometry only, so converting to a float here is fine;
  // displayed amounts always use the exact strings.
  const max = Math.max(...rows.map((row) => Number(row.total)))
  const grandTotal = Number(total)

  return (
    <ul className="category-bars">
      {rows.map((row) => {
        const amount = Number(row.total)
        const width = max > 0 ? (amount / max) * 100 : 0
        const share = grandTotal > 0 ? Math.round((amount / grandTotal) * 100) : 0
        const active = activeId === row.category_id
        return (
          <li
            key={row.category_id}
            className={`category-bar-row${active ? ' is-active' : ''}`}
            tabIndex={0}
            aria-label={`${row.category_name}: ${formatMoney(row.total)}, ${share}% of spending`}
            onPointerEnter={() => setActiveId(row.category_id)}
            onPointerLeave={() => setActiveId(null)}
            onFocus={() => setActiveId(row.category_id)}
            onBlur={() => setActiveId(null)}
          >
            <span className="category-bar-name">{row.category_name}</span>
            <span className="category-bar-track">
              <span className="category-bar-fill" style={{ width: `${width}%` }} />
              <span className="category-bar-value">{formatMoney(row.total)}</span>
            </span>
            {active && (
              <span className="chart-tooltip" role="tooltip">
                <strong>{formatMoney(row.total)}</strong>
                <span>
                  {row.category_name} · {share}% of spending
                </span>
              </span>
            )}
          </li>
        )
      })}
    </ul>
  )
}
