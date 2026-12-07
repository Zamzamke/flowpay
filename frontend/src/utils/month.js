// Helpers for 'YYYY-MM' month strings, the format the API's ?month= expects.

function pad(n) {
  return String(n).padStart(2, '0')
}

export function currentMonth(today = new Date()) {
  return `${today.getFullYear()}-${pad(today.getMonth() + 1)}`
}

export function shiftMonth(month, delta) {
  const [year, mon] = month.split('-').map(Number)
  const date = new Date(year, mon - 1 + delta, 1)
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}`
}

const labelFormat = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' })

export function monthLabel(month) {
  const [year, mon] = month.split('-').map(Number)
  return labelFormat.format(new Date(year, mon - 1, 1))
}
