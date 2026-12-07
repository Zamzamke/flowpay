import { isCancel } from 'axios'
import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'

import { createBudget, deleteBudget, listBudgets, updateBudget } from '../api/budgets'
import { listCategories } from '../api/categories'
import { BudgetForm } from '../components/BudgetForm'
import { BudgetMeter } from '../components/BudgetMeter'
import { MonthPicker } from '../components/MonthPicker'
import { Pagination } from '../components/Pagination'
import { currentMonth, monthLabel } from '../utils/month'

const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/

export function BudgetsPage() {
  // Month and page live in the URL (?month=2026-12&page=2) like the
  // transactions filters, so reloads and the back button keep them.
  const [searchParams, setSearchParams] = useSearchParams()
  const monthParam = searchParams.get('month')
  const month = monthParam && MONTH_PATTERN.test(monthParam) ? monthParam : currentMonth()
  const page = Math.max(1, Number.parseInt(searchParams.get('page') ?? '1', 10) || 1)

  // null until loaded, so "no categories" isn't shown while they load.
  const [loadedCategories, setLoadedCategories] = useState(null)
  // null = form closed, 'new' = adding, or the budget being edited.
  const [editing, setEditing] = useState(null)
  const [confirmingDelete, setConfirmingDelete] = useState(null)
  // True while a delete request is running, so "Yes" can't send a second one.
  const [deleting, setDeleting] = useState(false)
  const [actionError, setActionError] = useState(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [result, setResult] = useState({ key: null, status: null, data: null })

  useEffect(() => {
    const controller = new AbortController()
    listCategories({ signal: controller.signal })
      .then(setLoadedCategories)
      .catch(() => {}) // the form then offers no categories; the list still loads
    return () => controller.abort()
  }, [])

  const requestKey = `${month}|${page}#${reloadKey}`

  useEffect(() => {
    const controller = new AbortController()
    listBudgets(month, page, { signal: controller.signal })
      .then((data) => setResult({ key: requestKey, status: 'ready', data }))
      .catch((error) => {
        if (isCancel(error)) return
        // DRF answers 404 for a page past the end (e.g. a stale bookmark).
        if (error.response?.status === 404 && page > 1) {
          setSearchParams({ month }, { replace: true })
          return
        }
        setResult({ key: requestKey, status: 'error', data: null })
      })
    return () => controller.abort()
  }, [month, page, requestKey, setSearchParams])

  const status = result.key === requestKey ? result.status : 'loading'
  // Only show rows for the month on screen: while another month loads,
  // the old rows would be misleading under the new month's heading.
  const data = result.key?.startsWith(`${month}|`) ? result.data : null

  function goTo(nextMonth, nextPage = 1) {
    const params = {}
    if (nextMonth !== currentMonth()) params.month = nextMonth
    if (nextPage > 1) params.page = String(nextPage)
    setSearchParams(params)
  }

  function changeMonth(nextMonth) {
    setEditing(null)
    setConfirmingDelete(null)
    setActionError(null)
    goTo(nextMonth)
  }

  // Expense categories that can still get a budget this month. When editing,
  // the budget's own category stays in the list.
  const budgetedIds = new Set((data?.results ?? []).map((b) => b.category))
  const availableCategories = (loadedCategories ?? []).filter(
    (c) =>
      c.type === 'expense' &&
      (!budgetedIds.has(c.id) || (editing && editing !== 'new' && editing.category === c.id)),
  )

  async function handleSave(values) {
    if (editing === 'new') {
      await createBudget({ ...values, start_date: `${month}-01` })
    } else {
      // PATCH keeps the budget's own start date.
      await updateBudget(editing.id, values)
    }
    setEditing(null)
    setReloadKey((key) => key + 1)
  }

  async function handleDelete(budget) {
    setActionError(null)
    setDeleting(true)
    try {
      await deleteBudget(budget.id)
      setConfirmingDelete(null)
      if (data.results.length === 1 && page > 1) {
        // The last row on this page is gone: show the previous page.
        goTo(month, page - 1)
      } else {
        setReloadKey((key) => key + 1)
      }
    } catch {
      setActionError('Could not delete the budget. Please try again.')
    } finally {
      setDeleting(false)
    }
  }

  function renderActions(budget) {
    const name = `${budget.category_name} budget`
    if (confirmingDelete === budget.id) {
      return (
        <span className="confirm-delete">
          Delete?{' '}
          <button type="button" className="button-link danger" disabled={deleting} onClick={() => handleDelete(budget)}>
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
        <button type="button" className="button-link" onClick={() => setEditing(budget)} aria-label={`Edit ${name}`}>
          Edit
        </button>
        <button
          type="button"
          className="button-link"
          onClick={() => {
            setActionError(null)
            setConfirmingDelete(budget.id)
          }}
          aria-label={`Delete ${name}`}
        >
          Delete
        </button>
      </span>
    )
  }

  const noExpenseCategories = loadedCategories && !loadedCategories.some((c) => c.type === 'expense')

  return (
    <section>
      <div className="page-header">
        <h1>Budgets</h1>
        <MonthPicker month={month} onChange={changeMonth} />
      </div>

      {editing ? (
        <BudgetForm
          // A new key resets the form when switching between budgets.
          key={editing === 'new' ? 'new' : editing.id}
          budget={editing === 'new' ? null : editing}
          month={month}
          categories={availableCategories}
          onSubmit={handleSave}
          onCancel={() => setEditing(null)}
        />
      ) : (
        <div className="budget-toolbar">
          <button type="button" onClick={() => setEditing('new')} disabled={!data}>
            Add budget
          </button>
        </div>
      )}

      <div className="card">
        {actionError && (
          <p className="form-error" role="alert">
            {actionError}
          </p>
        )}

        {status === 'error' && (
          <div className="form-error" role="alert">
            Could not load budgets.{' '}
            <button type="button" className="button-link" onClick={() => setReloadKey((k) => k + 1)}>
              Try again
            </button>
          </div>
        )}

        {!data && status === 'loading' && <p className="page-status">Loading…</p>}

        {data && (
          <div className={status === 'loading' ? 'is-refreshing' : undefined} aria-busy={status === 'loading'}>
            {data.results.length > 0 ? (
              <ul className="budget-list" aria-label={`Budgets for ${monthLabel(month)}`}>
                {data.results.map((budget) => (
                  <li key={budget.id} className="budget-item">
                    <div className="budget-item-header">
                      <h2 className="budget-name">{budget.category_name}</h2>
                      {renderActions(budget)}
                    </div>
                    <BudgetMeter budget={budget} />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="empty-state">
                {noExpenseCategories ? (
                  <>
                    Budgets are set per expense category.{' '}
                    <Link to="/categories">Add an expense category</Link> first.
                  </>
                ) : (
                  `No budgets for ${monthLabel(month)} yet.`
                )}
              </p>
            )}
            <Pagination
              page={page}
              hasPrevious={Boolean(data.previous)}
              hasNext={Boolean(data.next)}
              onPageChange={(p) => goTo(month, p)}
            />
          </div>
        )}
      </div>
    </section>
  )
}
