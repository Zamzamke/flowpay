import { useState } from 'react'

import { todayISO } from '../utils/date'
import { parseApiError } from '../utils/errors'
import { formatMoney } from '../utils/format'
import { FormField } from './FormField'

// Add money to a goal (kind "deposit") or take money out ("withdrawal").
//
// onSubmit({ kind, amount, date, note }) must return a promise; API errors,
// such as withdrawing more than is saved, appear under the matching field.
export function ContributionForm({ goal, kind, onSubmit, onCancel }) {
  const [values, setValues] = useState({ amount: '', date: todayISO(), note: '' })
  const [errors, setErrors] = useState({ form: null, fields: {} })
  const [submitting, setSubmitting] = useState(false)
  const withdrawing = kind === 'withdrawal'

  function handleChange(event) {
    setValues({ ...values, [event.target.name]: event.target.value })
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setSubmitting(true)
    setErrors({ form: null, fields: {} })
    try {
      await onSubmit({ kind, ...values })
    } catch (error) {
      setErrors(parseApiError(error, 'Could not save. Please try again.'))
      setSubmitting(false)
    }
  }

  const { fields } = errors
  return (
    <form className="goal-panel" onSubmit={handleSubmit} noValidate aria-label={withdrawing ? 'Withdraw' : 'Add money'}>
      <h3>{withdrawing ? `Withdraw from ${goal.name}` : `Add money to ${goal.name}`}</h3>
      {withdrawing && <p className="form-hint">Available: {formatMoney(goal.saved_amount)}</p>}
      {errors.form && (
        <p className="form-error" role="alert">
          {errors.form}
        </p>
      )}
      <div className="form-grid">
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
          max={todayISO()}
          value={values.date}
          onChange={handleChange}
          error={fields.date}
          required
        />
        <FormField
          label="Note (optional)"
          name="note"
          value={values.note}
          onChange={handleChange}
          error={fields.note}
          maxLength={255}
        />
      </div>
      <div className="form-actions">
        <button type="button" className="button-secondary" onClick={onCancel} disabled={submitting}>
          Cancel
        </button>
        <button type="submit" disabled={submitting || !values.amount || !values.date}>
          {submitting ? 'Saving…' : withdrawing ? 'Withdraw' : 'Add money'}
        </button>
      </div>
    </form>
  )
}
