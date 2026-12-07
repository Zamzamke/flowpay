import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { describe, expect, it } from 'vitest'

import { installFakeServer } from '../test/fakeServer'
import { todayISO } from '../utils/date'
import { TransactionsPage } from './TransactionsPage'

const CATEGORIES = [
  { id: 1, name: 'Salary', type: 'income' },
  { id: 2, name: 'Rent', type: 'expense' },
  { id: 3, name: 'Food', type: 'expense' },
]

const RENT = { id: 10, category: 2, category_name: 'Rent', amount: '600.00', type: 'expense',
  date: '2026-12-01', description: 'December rent', created_at: '' }
const PAY = { id: 11, category: 1, category_name: 'Salary', amount: '5000.00', type: 'income',
  date: '2026-11-30', description: '', created_at: '' }

function page(results, { count = results.length, next = null, previous = null } = {}) {
  return { count, next, previous, results }
}

function LocationDisplay() {
  const location = useLocation()
  return <output data-testid="location">{location.search}</output>
}

function renderPage(path = '/transactions') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/transactions" element={<><TransactionsPage /><LocationDisplay /></>} />
      </Routes>
    </MemoryRouter>,
  )
}

const listCalls = (calls) => calls.filter((c) => c.key === 'GET /transactions/')

describe('TransactionsPage', () => {
  it('lists transactions with actions and a count', async () => {
    installFakeServer({
      'GET /categories/': () => [200, CATEGORIES],
      'GET /transactions/': () => [200, page([RENT, PAY])],
    })
    renderPage()
    expect(await screen.findByText('December rent')).toBeInTheDocument()
    expect(screen.getByText('2 transactions')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Edit December rent on 2026-12-01' })).toBeInTheDocument()
    // No pagination when everything fits on one page.
    expect(screen.queryByRole('navigation', { name: 'Pages' })).not.toBeInTheDocument()
  })

  it('pages through results using the URL', async () => {
    const calls = installFakeServer({
      'GET /categories/': () => [200, CATEGORIES],
      'GET /transactions/': (config) =>
        config.params.page === '2'
          ? [200, page([PAY], { count: 21, previous: 'p1' })]
          : [200, page([RENT], { count: 21, next: 'p2' })],
    })
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('December rent')
    await user.click(screen.getByRole('button', { name: 'Next' }))
    expect(await screen.findByText('Page 2')).toBeInTheDocument()
    expect(listCalls(calls).at(-1).params).toEqual({ page: '2' })
    expect(screen.getByTestId('location')).toHaveTextContent('?page=2')
  })

  it('applies filters from and to the URL, resetting the page', async () => {
    const calls = installFakeServer({
      'GET /categories/': () => [200, CATEGORIES],
      'GET /transactions/': () => [200, page([RENT])],
    })
    const user = userEvent.setup()
    renderPage('/transactions?page=3&date_from=2026-12-01')
    await screen.findByText('December rent')
    expect(listCalls(calls)[0].params).toEqual({ page: '3', date_from: '2026-12-01' })
    expect(screen.getByLabelText('From')).toHaveValue('2026-12-01')

    const filters = screen.getByRole('search')
    await user.selectOptions(within(filters).getByLabelText('Type'), 'expense')
    expect(listCalls(calls).at(-1).params).toEqual({ date_from: '2026-12-01', type: 'expense' })
    // The category filter only offers expense categories now.
    const categoryOptions = within(within(filters).getByLabelText('Category')).getAllByRole('option')
    expect(categoryOptions.map((o) => o.textContent)).toEqual(['All', 'Rent', 'Food'])

    await user.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(listCalls(calls).at(-1).params).toEqual({})
  })

  it('adds a transaction, offering only categories of the chosen type', async () => {
    let saved = []
    const calls = installFakeServer({
      'GET /categories/': () => [200, CATEGORIES],
      'GET /transactions/': () => [200, page(saved)],
      'POST /transactions/': (config) => {
        saved = [{ ...RENT, id: 99, ...JSON.parse(config.data), category_name: 'Food' }]
        return [201, saved[0]]
      },
    })
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('button', { name: 'Add transaction' }))

    const form = screen.getByRole('heading', { name: 'Add transaction' }).closest('form')
    const f = within(form)
    expect(f.getByLabelText('Date')).toHaveValue(todayISO())
    expect(within(f.getByLabelText('Category')).getAllByRole('option').map((o) => o.textContent))
      .toEqual(['Choose a category', 'Rent', 'Food'])

    await user.selectOptions(f.getByLabelText('Category'), 'Food')
    await user.type(f.getByLabelText('Amount'), '12.50')
    await user.type(f.getByLabelText('Description (optional)'), 'Lunch')
    // Switching type clears a category that no longer fits.
    await user.selectOptions(f.getByLabelText('Type'), 'income')
    expect(f.getByLabelText('Category')).toHaveValue('')
    await user.selectOptions(f.getByLabelText('Type'), 'expense')
    await user.selectOptions(f.getByLabelText('Category'), 'Food')
    await user.click(f.getByRole('button', { name: 'Add transaction' }))

    expect(await screen.findByText('Lunch')).toBeInTheDocument()
    expect(calls.find((c) => c.key === 'POST /transactions/').data).toEqual({
      type: 'expense', category: 3, amount: '12.50', date: todayISO(), description: 'Lunch',
    })
    expect(screen.queryByRole('heading', { name: 'Add transaction' })).not.toBeInTheDocument()
  })

  it('shows backend validation errors on the form', async () => {
    installFakeServer({
      'GET /categories/': () => [200, CATEGORIES],
      'GET /transactions/': () => [200, page([])],
      'POST /transactions/': () => [400, { date: ['Transaction date cannot be in the future.'] }],
    })
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('button', { name: 'Add transaction' }))
    const f = within(screen.getByRole('heading', { name: 'Add transaction' }).closest('form'))
    await user.selectOptions(f.getByLabelText('Category'), 'Rent')
    await user.type(f.getByLabelText('Amount'), '10')
    await user.click(f.getByRole('button', { name: 'Add transaction' }))
    expect(await screen.findByText('Transaction date cannot be in the future.')).toBeInTheDocument()
    expect(f.getByLabelText('Date')).toHaveAttribute('aria-invalid', 'true')
  })

  it('edits a transaction with its current values filled in', async () => {
    const calls = installFakeServer({
      'GET /categories/': () => [200, CATEGORIES],
      'GET /transactions/': () => [200, page([RENT])],
      'PUT /transactions/10/': (config) => [200, { ...RENT, ...JSON.parse(config.data) }],
    })
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('button', { name: 'Edit December rent on 2026-12-01' }))
    const f = within(screen.getByRole('heading', { name: 'Edit transaction' }).closest('form'))
    expect(f.getByLabelText('Amount')).toHaveValue(600)
    expect(f.getByLabelText('Category')).toHaveValue('2')
    await user.clear(f.getByLabelText('Amount'))
    await user.type(f.getByLabelText('Amount'), '650')
    await user.click(f.getByRole('button', { name: 'Save changes' }))
    await screen.findByRole('button', { name: 'Add transaction' })
    expect(calls.find((c) => c.key === 'PUT /transactions/10/').data).toMatchObject({ amount: '650', category: 2 })
  })

  it('asks for confirmation before deleting', async () => {
    let rows = [RENT, PAY]
    const calls = installFakeServer({
      'GET /categories/': () => [200, CATEGORIES],
      'GET /transactions/': () => [200, page(rows)],
      'DELETE /transactions/10/': () => {
        rows = [PAY]
        return [204, null]
      },
    })
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('button', { name: 'Delete December rent on 2026-12-01' }))
    await user.click(screen.getByRole('button', { name: 'No' }))
    expect(calls.some((c) => c.key.startsWith('DELETE'))).toBe(false)

    await user.click(screen.getByRole('button', { name: 'Delete December rent on 2026-12-01' }))
    await user.click(screen.getByRole('button', { name: 'Yes' }))
    expect(await screen.findByText('1 transaction')).toBeInTheDocument()
    expect(screen.queryByText('December rent')).not.toBeInTheDocument()
  })

  it('sends only one delete while the first is still running', async () => {
    let finish
    const calls = installFakeServer({
      'GET /categories/': () => [200, CATEGORIES],
      'GET /transactions/': () => [200, page([RENT])],
      'DELETE /transactions/10/': () => new Promise((resolve) => { finish = () => resolve([204, null]) }),
    })
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('button', { name: 'Delete December rent on 2026-12-01' }))
    await user.click(screen.getByRole('button', { name: 'Yes' }))
    expect(screen.getByRole('button', { name: 'Yes' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Yes' }))
    finish()
    await screen.findByRole('button', { name: 'Add transaction' })
    expect(calls.filter((c) => c.key.startsWith('DELETE'))).toHaveLength(1)
  })

  it('links to the categories page when the chosen type has no categories', async () => {
    installFakeServer({
      'GET /categories/': () => [200, [CATEGORIES[1]]],
      'GET /transactions/': () => [200, page([])],
    })
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('button', { name: 'Add transaction' }))
    const form = within(screen.getByRole('heading', { name: 'Add transaction' }).closest('form'))
    await form.findByRole('option', { name: 'Rent' })
    expect(form.queryByRole('link', { name: /Add an/ })).not.toBeInTheDocument()
    await user.selectOptions(form.getByLabelText('Type'), 'income')
    expect(form.getByRole('link', { name: 'Add an income category' })).toHaveAttribute('href', '/categories')
  })

  it('goes back a page when the last row on a page is deleted', async () => {
    const calls = installFakeServer({
      'GET /categories/': () => [200, CATEGORIES],
      'GET /transactions/': (config) =>
        config.params.page === '2'
          ? [200, page([PAY], { count: 21, previous: 'p1' })]
          : [200, page([RENT], { count: 20, next: null })],
      'DELETE /transactions/11/': () => [204, null],
    })
    const user = userEvent.setup()
    renderPage('/transactions?page=2')
    await user.click(await screen.findByRole('button', { name: /^Delete Salary/ }))
    await user.click(screen.getByRole('button', { name: 'Yes' }))
    expect(await screen.findByText('December rent')).toBeInTheDocument()
    expect(listCalls(calls).at(-1).params).toEqual({})
  })

  it('recovers from a page number past the end', async () => {
    installFakeServer({
      'GET /categories/': () => [200, CATEGORIES],
      'GET /transactions/': (config) =>
        config.params.page ? [404, { detail: 'Invalid page.' }] : [200, page([RENT])],
    })
    renderPage('/transactions?page=9')
    expect(await screen.findByText('December rent')).toBeInTheDocument()
    expect(screen.getByTestId('location')).toHaveTextContent(/^$/)
  })

  it('explains that a category is needed first', async () => {
    installFakeServer({
      'GET /categories/': () => [200, []],
      'GET /transactions/': () => [200, page([])],
    })
    renderPage()
    expect(await screen.findByText(/You need at least one category/)).toBeInTheDocument()
  })
})
