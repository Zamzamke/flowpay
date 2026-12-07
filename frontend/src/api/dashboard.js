import { api } from './client'

// month is 'YYYY-MM' or null for all time.
export async function getDashboard(month, { signal } = {}) {
  const params = month ? { month } : {}
  const { data } = await api.get('/dashboard/', { params, signal })
  return data
}
