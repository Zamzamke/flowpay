import { useState } from 'react'

import { parseApiError } from '../utils/errors'
import { FormField } from './FormField'

// Add or edit a savings goal. The target date is optional.
//
// onSubmit({ name, target_amount, target_date }) must return a promise; API
// errors are shown under the matching fields.
export function GoalForm({ goal, onSubmit, onCancel }) {
  const [values, setValues] = useState({
    name: goal?.name ?? '',
    target_amount: goal?.target_amount ?? '',
    target_date: goal?.target_date ?? '',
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
      // An empty date means "no target date", which the API takes as null.
      await onSubmit({ ...values, target_date: values.target_date || null })
    } catch (error) {
      setErrors(parseApiError(error, 'Could not save the goal. Please try again.'))
      setSubmitting(false)
    }
  }

  const { fields } = errors
  const editing = Boolean(goal)
  return (
    <form className="card goal-form" onSubmit={handleSubmit} noValidate>
      <h2>{editing ? `Edit ${goal.name}` : 'Add savings goal'}</h2>
      {errors.form && (
        <p className="form-error" role="alert">
          {errors.form}
        </p>
      )}
      <div className="form-grid">
        <FormField
          label="Name"
          name="name"
          value={values.name}
          onChange={handleChange}
          error={fields.name}
          maxLength={100}
          required
        />
        <FormField
          label="Target amount"
          name="target_amount"
          type="number"
          inputMode="decimal"
          min="0.01"
          step="0.01"
          value={values.target_amount}
          onChange={handleChange}
          error={fields.target_amount}
          required
        />
        <FormField
          label="Target date (optional)"
          name="target_date"
          type="date"
          value={values.target_date}
          onChange={handleChange}
          error={fields.target_date}
        />
      </div>
      <div className="form-actions">
        <button type="button" className="button-secondary" onClick={onCancel} disabled={submitting}>
          Cancel
        </button>
        <button type="submit" disabled={submitting || !values.name.trim() || !values.target_amount}>
          {submitting ? 'Saving…' : editing ? 'Save changes' : 'Add goal'}
        </button>
      </div>
    </form>
  )
}
