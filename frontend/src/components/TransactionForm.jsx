import { useState } from 'react'
import { Link } from 'react-router-dom'

import { todayISO } from '../utils/date'
import { parseApiError } from '../utils/errors'
import { FormField } from './FormField'
import { SelectField } from './SelectField'

function initialValues(transaction) {
  if (transaction) {
    const { type, category, amount, date, description } = transaction
    return { type, category: String(category), amount, date, description }
  }
  return { type: 'expense', category: '', amount: '', date: todayISO(), description: '' }
}

// Used both to add and to edit a transaction.
//
// onSubmit(values) must return a promise; if it rejects with an API error,
// the backend's messages are shown under the matching fields.
export function TransactionForm({ transaction, categories, onSubmit, onCancel }) {
  const [values, setValues] = useState(() => initialValues(transaction))
  const [errors, setErrors] = useState({ form: null, fields: {} })
  const [submitting, setSubmitting] = useState(false)

  // Only categories of the chosen type can be used (the backend rejects a
  // mismatch), so the dropdown only offers those.
  const matchingCategories = categories.filter((c) => c.type === values.type)

  function handleChange(event) {
    const { name, value } = event.target
    setValues((current) => {
      const next = { ...current, [name]: value }
      if (name === 'type') {
        // Clear a category that no longer fits the new type.
        const stillValid = categories.some((c) => String(c.id) === current.category && c.type === value)
        if (!stillValid) next.category = ''
      }
      return next
    })
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setSubmitting(true)
    setErrors({ form: null, fields: {} })
    try {
      await onSubmit({ ...values, category: Number(values.category) })
    } catch (error) {
      setErrors(parseApiError(error, 'Could not save the transaction. Please try again.'))
      setSubmitting(false)
    }
  }

  const { fields } = errors
  const editing = Boolean(transaction)
  return (
    <form className="card transaction-form" onSubmit={handleSubmit} noValidate>
      <h2>{editing ? 'Edit transaction' : 'Add transaction'}</h2>
      {errors.form && (
        <p className="form-error" role="alert">
          {errors.form}
        </p>
      )}
      <div className="form-grid">
        <SelectField label="Type" name="type" value={values.type} onChange={handleChange} error={fields.type}>
          <option value="expense">Expense</option>
          <option value="income">Income</option>
        </SelectField>
        <SelectField
          label="Category"
          name="category"
          value={values.category}
          onChange={handleChange}
          error={fields.category}
          required
        >
          <option value="">
            {matchingCategories.length ? 'Choose a category' : `No ${values.type} categories yet`}
          </option>
          {matchingCategories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </SelectField>
        {matchingCategories.length === 0 && (
          <p className="form-hint">
            <Link to="/categories">
              {values.type === 'income' ? 'Add an income category' : 'Add an expense category'}
            </Link>{' '}
            to use this type.
          </p>
        )}
        <FormField
          label="Amount"
          name="amount"
          type="number"
          inputMode="decimal"
          min="0.01"
          step="0.01"
          value={values.amount}
          onChange={handleChange}
          error={fields.amount}
          required
        />
        <FormField
          label="Date"
          name="date"
          type="date"
          value={values.date}
          onChange={handleChange}
          error={fields.date}
          required
        />
      </div>
      <FormField
        label="Description (optional)"
        name="description"
        value={values.description}
        onChange={handleChange}
        error={fields.description}
      />
      <div className="form-actions">
        <button type="button" className="button-secondary" onClick={onCancel} disabled={submitting}>
          Cancel
        </button>
        <button type="submit" disabled={submitting || !values.category || !values.amount || !values.date}>
          {submitting ? 'Saving…' : editing ? 'Save changes' : 'Add transaction'}
        </button>
      </div>
    </form>
  )
}
