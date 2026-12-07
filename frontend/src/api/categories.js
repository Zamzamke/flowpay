import { api } from './client'

// The categories endpoint is not paginated: it returns a plain list.
export async function listCategories({ signal } = {}) {
  const { data } = await api.get('/categories/', { signal })
  return data
}

export async function createCategory({ name, type }) {
  const { data } = await api.post('/categories/', { name, type })
  return data
}

// The backend answers 409 if transactions or budgets still use the category.
export async function deleteCategory(id) {
  await api.delete(`/categories/${id}/`)
}
