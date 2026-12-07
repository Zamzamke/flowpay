import { useEffect, useState } from 'react'

import { createCategory, deleteCategory, listCategories } from '../api/categories'
import { FormField } from '../components/FormField'
import { SelectField } from '../components/SelectField'
import { parseApiError } from '../utils/errors'

const TYPES = [
  { value: 'income', label: 'Income' },
  { value: 'expense', label: 'Expense' },
]

export function CategoriesPage() {
  const [categories, setCategories] = useState(null)
  const [loadError, setLoadError] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)

  const [form, setForm] = useState({ name: '', type: 'expense' })
  const [formErrors, setFormErrors] = useState({ form: null, fields: {} })
  const [saving, setSaving] = useState(false)

  const [confirmingDelete, setConfirmingDelete] = useState(null)
  // True while a delete request is running, so "Yes" can't send a second one.
  const [deleting, setDeleting] = useState(false)
  // Per-row message, e.g. the 409 "used by transactions or budgets".
  const [rowError, setRowError] = useState({ id: null, message: null })

  useEffect(() => {
    const controller = new AbortController()
    listCategories({ signal: controller.signal })
      .then((data) => {
        setCategories(data)
        setLoadError(false)
      })
      .catch((error) => {
        if (!controller.signal.aborted) setLoadError(Boolean(error))
      })
    return () => controller.abort()
  }, [reloadKey])

  function handleChange(event) {
    setForm({ ...form, [event.target.name]: event.target.value })
  }

  async function handleAdd(event) {
    event.preventDefault()
    setSaving(true)
    setFormErrors({ form: null, fields: {} })
    try {
      await createCategory(form)
      // Keep the chosen type: people often add several of one kind in a row.
      setForm({ name: '', type: form.type })
      setReloadKey((key) => key + 1)
    } catch (error) {
      setFormErrors(parseApiError(error, 'Could not add the category. Please try again.'))
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete(category) {
    setRowError({ id: null, message: null })
    setDeleting(true)
    try {
      await deleteCategory(category.id)
      setConfirmingDelete(null)
      setReloadKey((key) => key + 1)
    } catch (error) {
      setConfirmingDelete(null)
      setRowError({
        id: category.id,
        message: parseApiError(error, 'Could not delete the category. Please try again.').form,
      })
    } finally {
      setDeleting(false)
    }
  }

  function renderRow(category) {
    const label = `${category.name} (${category.type})`
    return (
      <li key={category.id} className="category-item">
        <div className="category-item-main">
          <span>{category.name}</span>
          {confirmingDelete === category.id ? (
            <span className="confirm-delete">
              Delete?{' '}
              <button
                type="button"
                className="button-link danger"
                disabled={deleting}
                onClick={() => handleDelete(category)}
              >
                Yes
              </button>{' '}
              <button type="button" className="button-link" disabled={deleting} onClick={() => setConfirmingDelete(null)}>
                No
              </button>
            </span>
          ) : (
            <button
              type="button"
              className="button-link"
              aria-label={`Delete ${label}`}
              onClick={() => {
                setRowError({ id: null, message: null })
                setConfirmingDelete(category.id)
              }}
            >
              Delete
            </button>
          )}
        </div>
        {rowError.id === category.id && (
          <p className="field-error" role="alert">
            {rowError.message}
          </p>
        )}
      </li>
    )
  }

  return (
    <section>
      <div className="page-header">
        <h1>Categories</h1>
      </div>

      <form className="card category-form" onSubmit={handleAdd} noValidate>
        <h2>Add category</h2>
        {formErrors.form && (
          <p className="form-error" role="alert">
            {formErrors.form}
          </p>
        )}
        <div className="category-form-fields">
          <FormField
            label="Name"
            name="name"
            value={form.name}
            onChange={handleChange}
            error={formErrors.fields.name}
            maxLength={100}
            required
          />
          <SelectField label="Type" name="type" value={form.type} onChange={handleChange} error={formErrors.fields.type}>
            {TYPES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </SelectField>
          <button type="submit" disabled={saving || !form.name.trim()}>
            {saving ? 'Adding…' : 'Add'}
          </button>
        </div>
      </form>

      {loadError && (
        <div className="form-error" role="alert">
          Could not load categories.{' '}
          <button type="button" className="button-link" onClick={() => setReloadKey((k) => k + 1)}>
            Try again
          </button>
        </div>
      )}

      {!categories && !loadError && <p className="page-status">Loading…</p>}

      {categories && (
        <div className="category-columns">
          {TYPES.map((t) => {
            const items = categories.filter((c) => c.type === t.value)
            return (
              <section key={t.value} className="card" aria-labelledby={`${t.value}-heading`}>
                <h2 id={`${t.value}-heading`}>{t.label}</h2>
                {items.length ? (
                  <ul className="category-list">{items.map(renderRow)}</ul>
                ) : (
                  <p className="empty-state">No {t.value} categories yet.</p>
                )}
              </section>
            )
          })}
        </div>
      )}
    </section>
  )
}
