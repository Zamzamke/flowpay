// Money arrives from the API as exact decimal strings such as "1234.50".
// Intl.NumberFormat formats a numeric string exactly, so the value is never
// turned into a binary float (which could misround money).
const moneyFormat = new Intl.NumberFormat(undefined, {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

export function formatMoney(value) {
  return moneyFormat.format(value)
}

// "2026-12-05" -> "5 Dec 2026". Built from the parts in local time, because
// new Date("2026-12-05") is read as UTC midnight and can show the previous
// day for users west of UTC.
const dateFormat = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' })

export function formatDate(isoDate) {
  const [year, month, day] = isoDate.split('-').map(Number)
  return dateFormat.format(new Date(year, month - 1, day))
}
