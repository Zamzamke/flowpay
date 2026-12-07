import { api } from './client'

// filters: { type, category, date_from, date_to, page } - empty values are skipped.
// Returns DRF's page: { count, next, previous, results }.
export async function listTransactions(filters = {}, { signal } = {}) {
  const params = Object.fromEntries(Object.entries(filters).filter(([, value]) => value))
  const { data } = await api.get('/transactions/', { params, signal })
  return data
}

export async function createTransaction(values) {
  const { data } = await api.post('/transactions/', values)
  return data
}

export async function updateTransaction(id, values) {
  const { data } = await api.put(`/transactions/${id}/`, values)
  return data
}

export async function deleteTransaction(id) {
  await api.delete(`/transactions/${id}/`)
}
