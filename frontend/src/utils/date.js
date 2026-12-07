// Today's date as 'YYYY-MM-DD' in the user's local time zone.
// (new Date().toISOString() would give the UTC date, which is a day off
// for part of every day east or west of UTC.)
export function todayISO(now = new Date()) {
  const pad = (n) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}
