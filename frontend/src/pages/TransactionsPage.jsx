import { isCancel } from 'axios'
import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'

import { listCategories } from '../api/categories'
import {
  createTransaction,
  deleteTransaction,
  listTransactions,
  updateTransaction,
} from '../api/transactions'
import { Pagination } from '../components/Pagination'
import { TransactionFilters } from '../components/TransactionFilters'
import { TransactionForm } from '../components/TransactionForm'
import { TransactionList } from '../components/TransactionList'

const FILTER_KEYS = ['type', 'category', 'date_from', 'date_to']

export function TransactionsPage() {
  // Filters and page live in the URL (?type=expense&page=2), so reloads,
  // bookmarks and the back button all keep them.
  const [searchParams, setSearchParams] = useSearchParams()
  const filters = Object.fromEntries(FILTER_KEYS.map((key) => [key, searchParams.get(key) ?? '']))
  const page = Math.max(1, Number.parseInt(searchParams.get('page') ?? '1', 10) || 1)

  // null until loaded, so "no categories" isn't shown while they load.
  const [loadedCategories, setLoadedCategories] = useState(null)
  const categories = loadedCategories ?? []
  // null = form closed, 'new' = adding, or the transaction being edited.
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
      .catch(() => {}) // the list below still shows its own error state
    return () => controller.abort()
  }, [])

  const query = searchParams.toString()
  const requestKey = `${query}#${reloadKey}`

  useEffect(() => {
    const controller = new AbortController()
    const params = Object.fromEntries(new URLSearchParams(query))
    listTransactions(params, { signal: controller.signal })
      .then((data) => setResult({ key: requestKey, status: 'ready', data }))
      .catch((error) => {
        if (isCancel(error)) return
        // DRF answers 404 for a page past the end (e.g. a stale bookmark).
        if (error.response?.status === 404 && params.page) {
          setSearchParams((current) => {
            const next = new URLSearchParams(current)
            next.delete('page')
            return next
          }, { replace: true })
          return
        }
        setResult({ key: requestKey, status: 'error', data: null })
      })
    return () => controller.abort()
  }, [query, requestKey, setSearchParams])

  const status = result.key === requestKey ? result.status : 'loading'
  const { data } = result

  function updateParams(changes) {
    setSearchParams((current) => {
      const next = new URLSearchParams(current)
      for (const [key, value] of Object.entries(changes)) {
        if (value) next.set(key, value)
        else next.delete(key)
      }
      return next
    })
  }

  function handleFilterChange(name, value) {
    const changes = { [name]: value, page: '' } // any filter change starts at page 1
    if (name === 'type' && value && filters.category) {
      // Drop a category filter that no longer fits the chosen type.
      const category = categories.find((c) => String(c.id) === filters.category)
      if (category && category.type !== value) changes.category = ''
    }
    updateParams(changes)
  }

  function clearFilters() {
    setSearchParams({})
  }

  async function handleSave(values) {
    if (editing === 'new') await createTransaction(values)
    else await updateTransaction(editing.id, values)
    setEditing(null)
    setReloadKey((key) => key + 1)
  }

  async function handleDelete(txn) {
    setActionError(null)
    setDeleting(true)
    try {
      await deleteTransaction(txn.id)
      setConfirmingDelete(null)
      if (data.results.length === 1 && page > 1) {
        // The last row on this page is gone: show the previous page.
        updateParams({ page: page - 1 > 1 ? String(page - 1) : '' })
      } else {
        setReloadKey((key) => key + 1)
      }
    } catch {
      setActionError('Could not delete the transaction. Please try again.')
    } finally {
      setDeleting(false)
    }
  }

  function renderActions(txn) {
    if (confirmingDelete === txn.id) {
      return (
        <span className="confirm-delete">
          Delete?{' '}
          <button type="button" className="button-link danger" disabled={deleting} onClick={() => handleDelete(txn)}>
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
        <button
          type="button"
          className="button-link"
          onClick={() => setEditing(txn)}
          aria-label={`Edit ${txn.description || txn.category_name} on ${txn.date}`}
        >
          Edit
        </button>
        <button
          type="button"
          className="button-link"
          onClick={() => setConfirmingDelete(txn.id)}
          aria-label={`Delete ${txn.description || txn.category_name} on ${txn.date}`}
        >
          Delete
        </button>
      </span>
    )
  }

  const filtered = FILTER_KEYS.some((key) => filters[key])

  return (
    <section>
      <div className="page-header">
        <h1>Transactions</h1>
        {!editing && <button type="button" onClick={() => setEditing('new')}>Add transaction</button>}
      </div>

      {editing && (
        <TransactionForm
          // A new key resets the form when switching between transactions.
          key={editing === 'new' ? 'new' : editing.id}
          transaction={editing === 'new' ? null : editing}
          categories={categories}
          onSubmit={handleSave}
          onCancel={() => setEditing(null)}
        />
      )}

      <div className="card">
        <TransactionFilters
          filters={filters}
          categories={categories}
          onChange={handleFilterChange}
          onClear={clearFilters}
        />

        {actionError && (
          <p className="form-error" role="alert">
            {actionError}
          </p>
        )}

        {status === 'error' && (
          <div className="form-error" role="alert">
            Could not load transactions.{' '}
            <button type="button" className="button-link" onClick={() => setReloadKey((k) => k + 1)}>
              Try again
            </button>
          </div>
        )}

        {!data && status === 'loading' && <p className="page-status">Loading…</p>}

        {data && (
          <div className={status === 'loading' ? 'is-refreshing' : undefined} aria-busy={status === 'loading'}>
            <p className="list-summary">
              {data.count === 1 ? '1 transaction' : `${data.count} transactions`}
              {filtered && ' match these filters'}
            </p>
            {data.results.length > 0 ? (
              <TransactionList transactions={data.results} renderActions={renderActions} />
            ) : (
              <p className="empty-state">
                {filtered
                  ? 'No transactions match these filters.'
                  : loadedCategories?.length === 0
                    ? (
                        <>
                          No transactions yet. You need at least one category first:{' '}
                          <Link to="/categories">add a category</Link>.
                        </>
                      )
                    : 'No transactions yet. Add your first one above.'}
              </p>
            )}
            <Pagination
              page={page}
              hasPrevious={Boolean(data.previous)}
              hasNext={Boolean(data.next)}
              onPageChange={(p) => updateParams({ page: p > 1 ? String(p) : '' })}
            />
          </div>
        )}
      </div>
    </section>
  )
}
