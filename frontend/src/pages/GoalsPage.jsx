import { isCancel } from 'axios'
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'

import { addContribution, createGoal, deleteGoal, listGoals, updateGoal } from '../api/goals'
import { ContributionForm } from '../components/ContributionForm'
import { ContributionHistory } from '../components/ContributionHistory'
import { GoalForm } from '../components/GoalForm'
import { GoalMeter } from '../components/GoalMeter'
import { Pagination } from '../components/Pagination'

const FILTERS = [
  { value: '', label: 'All' },
  { value: 'active', label: 'In progress' },
  { value: 'completed', label: 'Reached' },
]

export function GoalsPage() {
  // Filter and page live in the URL (?status=active&page=2).
  const [searchParams, setSearchParams] = useSearchParams()
  const statusParam = searchParams.get('status') ?? ''
  const filter = FILTERS.some((f) => f.value === statusParam) ? statusParam : ''
  const page = Math.max(1, Number.parseInt(searchParams.get('page') ?? '1', 10) || 1)

  // null = form closed, 'new' = adding, or the goal being edited.
  const [editing, setEditing] = useState(null)
  // The one open panel on the page: { goalId, kind: 'deposit' | 'withdrawal' | 'history' }.
  const [panel, setPanel] = useState(null)
  const [confirmingDelete, setConfirmingDelete] = useState(null)
  // True while a delete request is running, so "Yes" can't send a second one.
  const [deleting, setDeleting] = useState(false)
  const [actionError, setActionError] = useState(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [result, setResult] = useState({ key: null, status: null, data: null })

  const requestKey = `${filter}|${page}#${reloadKey}`

  useEffect(() => {
    const controller = new AbortController()
    listGoals({ status: filter, page }, { signal: controller.signal })
      .then((data) => setResult({ key: requestKey, status: 'ready', data }))
      .catch((error) => {
        if (isCancel(error)) return
        // DRF answers 404 for a page past the end (e.g. a stale bookmark).
        if (error.response?.status === 404 && page > 1) {
          setSearchParams(filter ? { status: filter } : {}, { replace: true })
          return
        }
        setResult({ key: requestKey, status: 'error', data: null })
      })
    return () => controller.abort()
  }, [filter, page, requestKey, setSearchParams])

  const status = result.key === requestKey ? result.status : 'loading'
  const { data } = result
  const reload = () => setReloadKey((key) => key + 1)

  function goTo(nextFilter, nextPage = 1) {
    const params = {}
    if (nextFilter) params.status = nextFilter
    if (nextPage > 1) params.page = String(nextPage)
    setSearchParams(params)
  }

  function openForm(goalOrNew) {
    setPanel(null)
    setEditing(goalOrNew)
  }

  function openPanel(goal, kind) {
    setEditing(null)
    setActionError(null)
    setPanel({ goalId: goal.id, kind })
  }

  async function handleSaveGoal(values) {
    if (editing === 'new') await createGoal(values)
    else await updateGoal(editing.id, values)
    setEditing(null)
    reload()
  }

  async function handleContribution(goal, values) {
    await addContribution(goal.id, values)
    setPanel(null)
    reload()
  }

  async function handleDelete(goal) {
    setActionError(null)
    setDeleting(true)
    try {
      await deleteGoal(goal.id)
      setConfirmingDelete(null)
      if (panel?.goalId === goal.id) setPanel(null)
      if (data.results.length === 1 && page > 1) goTo(filter, page - 1)
      else reload()
    } catch {
      setActionError('Could not delete the goal. Please try again.')
    } finally {
      setDeleting(false)
    }
  }

  function renderActions(goal) {
    if (confirmingDelete === goal.id) {
      return (
        <span className="confirm-delete">
          Delete this goal and its history?{' '}
          <button type="button" className="button-link danger" disabled={deleting} onClick={() => handleDelete(goal)}>
            Yes
          </button>{' '}
          <button type="button" className="button-link" disabled={deleting} onClick={() => setConfirmingDelete(null)}>
            No
          </button>
        </span>
      )
    }
    return (
      <span className="row-buttons">
        <button type="button" className="button-link" onClick={() => openForm(goal)} aria-label={`Edit ${goal.name}`}>
          Edit
        </button>
        <button
          type="button"
          className="button-link"
          onClick={() => {
            setActionError(null)
            setConfirmingDelete(goal.id)
          }}
          aria-label={`Delete ${goal.name}`}
        >
          Delete
        </button>
      </span>
    )
  }

  function renderPanel(goal) {
    if (panel?.goalId !== goal.id) return null
    if (panel.kind === 'history') {
      return <ContributionHistory goal={goal} onChanged={reload} onClose={() => setPanel(null)} />
    }
    return (
      <ContributionForm
        key={panel.kind}
        goal={goal}
        kind={panel.kind}
        onSubmit={(values) => handleContribution(goal, values)}
        onCancel={() => setPanel(null)}
      />
    )
  }

  const emptyMessage = {
    '': 'No savings goals yet. Add one to start tracking your progress.',
    active: 'No goals in progress.',
    completed: 'No goals reached yet.',
  }[filter]

  return (
    <section>
      <div className="page-header">
        <h1>Savings goals</h1>
        {!editing && (
          <button type="button" onClick={() => openForm('new')}>
            Add goal
          </button>
        )}
      </div>

      {editing && (
        <GoalForm
          // A new key resets the form when switching between goals.
          key={editing === 'new' ? 'new' : editing.id}
          goal={editing === 'new' ? null : editing}
          onSubmit={handleSaveGoal}
          onCancel={() => setEditing(null)}
        />
      )}

      <div className="segmented" role="group" aria-label="Show">
        {FILTERS.map((f) => (
          <button
            key={f.value}
            type="button"
            className="button-secondary"
            aria-pressed={filter === f.value}
            onClick={() => {
              setPanel(null)
              goTo(f.value)
            }}
          >
            {f.label}
          </button>
        ))}
      </div>

      {actionError && (
        <p className="form-error" role="alert">
          {actionError}
        </p>
      )}

      {status === 'error' && (
        <div className="form-error" role="alert">
          Could not load goals.{' '}
          <button type="button" className="button-link" onClick={reload}>
            Try again
          </button>
        </div>
      )}

      {!data && status === 'loading' && <p className="page-status">Loading…</p>}

      {data && (
        <div className={status === 'loading' ? 'is-refreshing' : undefined} aria-busy={status === 'loading'}>
          {data.results.length === 0 ? (
            <div className="card">
              <p className="empty-state">{emptyMessage}</p>
            </div>
          ) : (
            <ul className="goal-list">
              {data.results.map((goal) => (
                <li key={goal.id} className="card goal-card">
                  <div className="budget-item-header">
                    <h2 className="budget-name">{goal.name}</h2>
                    {renderActions(goal)}
                  </div>
                  <GoalMeter goal={goal} />
                  <div className="goal-buttons">
                    <button type="button" className="button-secondary" onClick={() => openPanel(goal, 'deposit')}>
                      Add money
                    </button>
                    <button
                      type="button"
                      className="button-secondary"
                      onClick={() => openPanel(goal, 'withdrawal')}
                      disabled={Number(goal.saved_amount) <= 0}
                    >
                      Withdraw
                    </button>
                    <button
                      type="button"
                      className="button-secondary"
                      aria-expanded={panel?.goalId === goal.id && panel.kind === 'history'}
                      onClick={() =>
                        panel?.goalId === goal.id && panel.kind === 'history' ? setPanel(null) : openPanel(goal, 'history')
                      }
                    >
                      History
                    </button>
                  </div>
                  {renderPanel(goal)}
                </li>
              ))}
            </ul>
          )}
          <Pagination
            page={page}
            hasPrevious={Boolean(data.previous)}
            hasNext={Boolean(data.next)}
            onPageChange={(p) => goTo(filter, p)}
          />
        </div>
      )}
    </section>
  )
}
