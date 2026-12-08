import { isCancel } from 'axios'
import { useEffect, useState } from 'react'

import { deleteContribution, listContributions } from '../api/goals'
import { parseApiError } from '../utils/errors'
import { formatDate, formatMoney } from '../utils/format'
import { Pagination } from './Pagination'

// A goal's deposits and withdrawals, newest first, with delete.
//
// onChanged() is called after a delete so the page can refresh the goal's
// saved amount.
export function ContributionHistory({ goal, onChanged, onClose }) {
  const [page, setPage] = useState(1)
  const [reloadKey, setReloadKey] = useState(0)
  const [result, setResult] = useState({ key: null, status: null, data: null })
  const [confirmingDelete, setConfirmingDelete] = useState(null)
  // True while a delete request is running, so "Yes" can't send a second one.
  const [deleting, setDeleting] = useState(false)
  const [rowError, setRowError] = useState({ id: null, message: null })

  const requestKey = `${page}#${reloadKey}`

  useEffect(() => {
    const controller = new AbortController()
    listContributions(goal.id, page, { signal: controller.signal })
      .then((data) => setResult({ key: requestKey, status: 'ready', data }))
      .catch((error) => {
        if (isCancel(error)) return
        // A page past the end (after deleting its last row): go back one.
        if (error.response?.status === 404 && page > 1) {
          setPage(page - 1)
          return
        }
        setResult({ key: requestKey, status: 'error', data: null })
      })
    return () => controller.abort()
  }, [goal.id, page, requestKey])

  const status = result.key === requestKey ? result.status : 'loading'
  const { data } = result

  async function handleDelete(contribution) {
    setRowError({ id: null, message: null })
    setDeleting(true)
    try {
      await deleteContribution(goal.id, contribution.id)
      setConfirmingDelete(null)
      setReloadKey((key) => key + 1)
      onChanged()
    } catch (error) {
      setConfirmingDelete(null)
      setRowError({
        id: contribution.id,
        message: parseApiError(error, 'Could not delete. Please try again.').form,
      })
    } finally {
      setDeleting(false)
    }
  }

  function describe(c) {
    return `${c.kind === 'withdrawal' ? 'withdrawal' : 'deposit'} of ${formatMoney(c.amount)} on ${formatDate(c.date)}`
  }

  return (
    <section className="goal-panel" aria-label={`${goal.name} history`}>
      <div className="goal-panel-header">
        <h3>History</h3>
        <button type="button" className="button-link" onClick={onClose}>
          Close
        </button>
      </div>

      {status === 'error' && (
        <div className="form-error" role="alert">
          Could not load the history.{' '}
          <button type="button" className="button-link" onClick={() => setReloadKey((k) => k + 1)}>
            Try again
          </button>
        </div>
      )}
      {!data && status === 'loading' && <p className="page-status">Loading…</p>}

      {data && (
        <div className={status === 'loading' ? 'is-refreshing' : undefined} aria-busy={status === 'loading'}>
          {data.results.length === 0 ? (
            <p className="empty-state">Nothing added yet.</p>
          ) : (
            <ul className="contribution-list">
              {data.results.map((c) => (
                <li key={c.id} className="contribution-item">
                  <div className="contribution-main">
                    <span className="contribution-date">{formatDate(c.date)}</span>
                    <span className="contribution-note">{c.note}</span>
                    <span className={`contribution-amount is-${c.kind}`}>
                      {c.kind === 'withdrawal' ? '−' : '+'}
                      {formatMoney(c.amount)}
                      <span className="visually-hidden">{c.kind === 'withdrawal' ? ' withdrawn' : ' added'}</span>
                    </span>
                    {confirmingDelete === c.id ? (
                      <span className="confirm-delete">
                        Delete?{' '}
                        <button
                          type="button"
                          className="button-link danger"
                          disabled={deleting}
                          onClick={() => handleDelete(c)}
                        >
                          Yes
                        </button>{' '}
                        <button
                          type="button"
                          className="button-link"
                          disabled={deleting}
                          onClick={() => setConfirmingDelete(null)}
                        >
                          No
                        </button>
                      </span>
                    ) : (
                      <button
                        type="button"
                        className="button-link"
                        aria-label={`Delete ${describe(c)}`}
                        onClick={() => {
                          setRowError({ id: null, message: null })
                          setConfirmingDelete(c.id)
                        }}
                      >
                        Delete
                      </button>
                    )}
                  </div>
                  {rowError.id === c.id && (
                    <p className="field-error" role="alert">
                      {rowError.message}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
          <Pagination
            page={page}
            hasPrevious={Boolean(data.previous)}
            hasNext={Boolean(data.next)}
            onPageChange={setPage}
          />
        </div>
      )}
    </section>
  )
}
