import { api } from './client'

// month: 'YYYY-MM'. Returns DRF's page: { count, next, previous, results }.
// Each budget includes spent, remaining, percent_used and is_over_budget,
// calculated by the backend from real transactions.
export async function listBudgets(month, page = 1, { signal } = {}) {
  const params = { month }
  if (page > 1) params.page = page
  const { data } = await api.get('/budgets/', { params, signal })
  return data
}

export async function createBudget(values) {
  const { data } = await api.post('/budgets/', values)
  return data
}

export async function updateBudget(id, values) {
  const { data } = await api.patch(`/budgets/${id}/`, values)
  return data
}

export async function deleteBudget(id) {
  await api.delete(`/budgets/${id}/`)
}
