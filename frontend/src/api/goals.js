import { api } from './client'

// status: '' (all), 'active' or 'completed'. Returns DRF's page:
// { count, next, previous, results }. Each goal includes saved_amount,
// remaining_amount, percent_complete and is_complete, calculated by the
// backend from the goal's contributions.
export async function listGoals({ status = '', page = 1 } = {}, { signal } = {}) {
  const params = {}
  if (status) params.status = status
  if (page > 1) params.page = page
  const { data } = await api.get('/goals/', { params, signal })
  return data
}

export async function createGoal(values) {
  const { data } = await api.post('/goals/', values)
  return data
}

export async function updateGoal(id, values) {
  const { data } = await api.patch(`/goals/${id}/`, values)
  return data
}

export async function deleteGoal(id) {
  await api.delete(`/goals/${id}/`)
}

// A goal's deposits and withdrawals, newest first (paginated).
export async function listContributions(goalId, page = 1, { signal } = {}) {
  const params = page > 1 ? { page } : {}
  const { data } = await api.get(`/goals/${goalId}/contributions/`, { params, signal })
  return data
}

// values: { kind: 'deposit' | 'withdrawal', amount, date, note }
export async function addContribution(goalId, values) {
  const { data } = await api.post(`/goals/${goalId}/contributions/`, values)
  return data
}

// The backend answers 409 for a deposit that later withdrawals depend on.
export async function deleteContribution(goalId, id) {
  await api.delete(`/goals/${goalId}/contributions/${id}/`)
}
