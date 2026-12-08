import { useState } from 'react'
import { Link } from 'react-router-dom'

import { parseApiError } from '../utils/errors'
import { monthLabel } from '../utils/month'
import { FormField } from './FormField'
import { SelectField } from './SelectField'

// Add or edit a monthly budget.
//
// month: 'YYYY-MM' the budget is for (the month on screen when adding).
// categories: the expense categories that may be chosen.
// onSubmit({ category, amount }) must return a promise; API errors are
// shown under the matching fields.
export function BudgetForm({ budget, month, categories, onSubmit, onCancel }) {
  const [values, setValues] = useState({
    category: budget ? String(budget.category) : '',
    amount: budget ? budget.amount : '',
  })
  const [errors, setErrors] = useState({ form: null, fields: {} })
  const [submitting, setSubmitting] = useState(false)

  function handleChange(event) {
    setValues({ ...values, [event.target.name]: event.target.value })
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setSubmitting(true)
    setErrors({ form: null, fields: {} })
    try {
      await onSubmit({ category: Number(values.category), amount: values.amount })
    } catch (error) {
      setErrors(parseApiError(error, 'Could not save the budget. Please try again.'))
      setSubmitting(false)
    }
  }

  const { fields } = errors
  const editing = Boolean(budget)
  const title = `${editing ? 'Edit' : 'Add'} budget for ${monthLabel(month)}`
  return (
    <form className="card budget-form" onSubmit={handleSubmit} noValidate>
      <h2>{title}</h2>
      {(errors.form || fields.start_date) && (
        <p className="form-error" role="alert">
          {errors.form || fields.start_date}
        </p>
      )}
      <div className="form-grid">
        <SelectField
          label="Category"
          name="category"
          value={values.category}
          onChange={handleChange}
          error={fields.category}
          required
        >
          <option value="">{categories.length ? 'Choose a category' : 'No categories available'}</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </SelectField>
        <FormField
          label="Monthly limit"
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
        {!editing && categories.length === 0 && (
          <p className="form-hint">
            Every expense category already has a budget this month, or you have none yet.{' '}
            <Link to="/categories">Manage categories</Link>.
          </p>
        )}
      </div>
      <div className="form-actions">
        <button type="button" className="button-secondary" onClick={onCancel} disabled={submitting}>
          Cancel
        </button>
        <button type="submit" disabled={submitting || !values.category || !values.amount}>
          {submitting ? 'Saving…' : editing ? 'Save changes' : 'Add budget'}
        </button>
      </div>
    </form>
  )
}
