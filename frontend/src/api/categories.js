import { api } from './client'

// The categories endpoint is not paginated: it returns a plain list.
export async function listCategories({ signal } = {}) {
  const { data } = await api.get('/categories/', { signal })
  return data
}
