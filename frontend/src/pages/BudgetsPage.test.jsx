import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'

import { installFakeServer } from '../test/fakeServer'
import { BudgetsPage } from './BudgetsPage'

const CATEGORIES = [
  { id: 1, name: 'Salary', type: 'income', created_at: '' },
  { id: 2, name: 'Food', type: 'expense', created_at: '' },
  { id: 3, name: 'Rent', type: 'expense', created_at: '' },
  { id: 4, name: 'Fun', type: 'expense', created_at: '' },
]

function budget(overrides) {
  return {
    id: 10,
    category: 2,
    category_name: 'Food',
    amount: '200.00',
    period: 'monthly',
    start_date: '2026-03-01',
    end_date: '2026-03-31',
    spent: '50.00',
    remaining: '150.00',
    percent_used: 25,
    is_over_budget: false,
    created_at: '',
    ...overrides,
  }
}

const page = (results, extra = {}) => [200, { count: results.length, next: null, previous: null, results, ...extra }]

function renderPage(url = '/budgets?month=2026-03') {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <BudgetsPage />
    </MemoryRouter>,
  )
}

const row = (name) => screen.getByRole('heading', { name }).closest('li')

describe('BudgetsPage', () => {
  it('shows each budget with its meter, status and remaining amount', async () => {
    const calls = installFakeServer({
      'GET /categories/': () => [200, CATEGORIES],
      'GET /budgets/': () =>
        page([
          budget(),
          budget({ id: 11, category: 3, category_name: 'Rent', amount: '100.00', spent: '85.00', remaining: '15.00', percent_used: 85 }),
          budget({ id: 12, category: 4, category_name: 'Fun', amount: '100.00', spent: '130.00', remaining: '-30.00', percent_used: 130, is_over_budget: true }),
        ]),
    })
    renderPage()
    await screen.findByRole('heading', { name: 'Food' })

    expect(calls.find((c) => c.key === 'GET /budgets/').params).toEqual({ month: '2026-03' })
    expect(screen.getByText('March 2026')).toBeInTheDocument()

    expect(within(row('Food')).getByText(/On track/)).toHaveTextContent('On track · 150.00 left')
    expect(within(row('Rent')).getByText(/Nearly used/)).toBeInTheDocument()
    expect(within(row('Fun')).getByText(/Over budget/)).toHaveTextContent('Over budget · Over by 30.00')

    const overMeter = within(row('Fun')).getByRole('meter')
    expect(overMeter).toHaveAttribute('aria-valuenow', '100')
    expect(overMeter).toHaveAttribute('aria-valuetext', '130% used. Over by 30.00.')
    expect(overMeter.firstChild).toHaveStyle({ width: '100%' })
    expect(within(row('Food')).getByRole('meter').firstChild).toHaveStyle({ width: '25%' })
  })

  it('moves between months and loads that month', async () => {
    const calls = installFakeServer({
      'GET /categories/': () => [200, CATEGORIES],
      'GET /budgets/': (config) => (config.params.month === '2026-03' ? page([budget()]) : page([])),
    })
    const user = userEvent.setup()
    renderPage()
    await screen.findByRole('heading', { name: 'Food' })
    await user.click(screen.getByRole('button', { name: 'Next month' }))
    expect(await screen.findByText('No budgets for April 2026 yet.')).toBeInTheDocument()
    expect(calls.filter((c) => c.key === 'GET /budgets/').at(-1).params).toEqual({ month: '2026-04' })
  })

  it('adds a budget for the month on screen, offering only unbudgeted expense categories', async () => {
    let rows = [budget()]
    const calls = installFakeServer({
      'GET /categories/': () => [200, CATEGORIES],
      'GET /budgets/': () => page(rows),
      'POST /budgets/': (config) => {
        const body = JSON.parse(config.data)
        rows = [...rows, budget({ id: 20, category: 3, category_name: 'Rent', amount: body.amount, spent: '0.00', remaining: body.amount, percent_used: 0 })]
        return [201, rows.at(-1)]
      },
    })
    const user = userEvent.setup()
    renderPage()
    await screen.findByRole('heading', { name: 'Food' })
    await user.click(screen.getByRole('button', { name: 'Add budget' }))

    expect(screen.getByRole('heading', { name: 'Add budget for March 2026' })).toBeInTheDocument()
    const options = within(screen.getByLabelText('Category')).getAllByRole('option').map((o) => o.textContent)
    expect(options).toEqual(['Choose a category', 'Rent', 'Fun'])

    await user.selectOptions(screen.getByLabelText('Category'), 'Rent')
    await user.type(screen.getByLabelText('Monthly limit'), '900')
    await user.click(screen.getByRole('button', { name: 'Add budget' }))

    expect(await screen.findByRole('heading', { name: 'Rent' })).toBeInTheDocument()
    expect(calls.find((c) => c.key === 'POST /budgets/').data).toEqual({
      category: 3,
      amount: '900',
      start_date: '2026-03-01',
    })
    expect(screen.queryByRole('heading', { name: /Add budget for/ })).not.toBeInTheDocument()
  })

  it('shows backend validation errors on the form', async () => {
    installFakeServer({
      'GET /categories/': () => [200, CATEGORIES],
      'GET /budgets/': () => page([]),
      'POST /budgets/': () => [400, { amount: ['Ensure this value is greater than or equal to 0.01.'] }],
    })
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('No budgets for March 2026 yet.')
    await user.click(screen.getByRole('button', { name: 'Add budget' }))
    await user.selectOptions(screen.getByLabelText('Category'), 'Food')
    await user.type(screen.getByLabelText('Monthly limit'), '0')
    await user.click(screen.getByRole('button', { name: 'Add budget' }))
    expect(await screen.findByText('Ensure this value is greater than or equal to 0.01.')).toBeInTheDocument()
    expect(screen.getByLabelText('Monthly limit')).toHaveAttribute('aria-invalid', 'true')
  })

  it('edits a budget with PATCH, keeping its own category available', async () => {
    let rows = [budget(), budget({ id: 11, category: 3, category_name: 'Rent' })]
    const calls = installFakeServer({
      'GET /categories/': () => [200, CATEGORIES],
      'GET /budgets/': () => page(rows),
      'PATCH /budgets/10/': (config) => {
        const body = JSON.parse(config.data)
        rows = [budget({ amount: body.amount, remaining: '250.00', percent_used: 16.7 }), rows[1]]
        return [200, rows[0]]
      },
    })
    const user = userEvent.setup()
    renderPage()
    await screen.findByRole('heading', { name: 'Food' })
    await user.click(screen.getByRole('button', { name: 'Edit Food budget' }))

    const options = within(screen.getByLabelText('Category')).getAllByRole('option').map((o) => o.textContent)
    expect(options).toEqual(['Choose a category', 'Food', 'Fun'])
    expect(screen.getByLabelText('Category')).toHaveValue('2')
    expect(screen.getByLabelText('Monthly limit')).toHaveValue(200)

    await user.clear(screen.getByLabelText('Monthly limit'))
    await user.type(screen.getByLabelText('Monthly limit'), '300')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))

    expect(await within(row('Food')).findByText(/250\.00 left/)).toBeInTheDocument()
    expect(calls.find((c) => c.key === 'PATCH /budgets/10/').data).toEqual({ category: 2, amount: '300' })
  })

  it('deletes a budget after confirmation and sends only one request', async () => {
    let rows = [budget()]
    let release
    const calls = installFakeServer({
      'GET /categories/': () => [200, CATEGORIES],
      'GET /budgets/': () => page(rows),
      'DELETE /budgets/10/': () =>
        new Promise((resolve) => {
          release = () => {
            rows = []
            resolve([204, null])
          }
        }),
    })
    const user = userEvent.setup()
    renderPage()
    await screen.findByRole('heading', { name: 'Food' })
    await user.click(screen.getByRole('button', { name: 'Delete Food budget' }))
    const yes = screen.getByRole('button', { name: 'Yes' })
    await user.click(yes)
    expect(yes).toBeDisabled()
    await user.click(yes)
    release()

    expect(await screen.findByText('No budgets for March 2026 yet.')).toBeInTheDocument()
    expect(calls.filter((c) => c.key === 'DELETE /budgets/10/')).toHaveLength(1)
  })

  it('points to categories when there are no expense categories', async () => {
    installFakeServer({
      'GET /categories/': () => [200, [CATEGORIES[0]]],
      'GET /budgets/': () => page([]),
    })
    renderPage()
    expect(await screen.findByRole('link', { name: 'Add an expense category' })).toHaveAttribute('href', '/categories')
  })

  it('shows an error with a retry when budgets fail to load', async () => {
    let fail = true
    installFakeServer({
      'GET /categories/': () => [200, CATEGORIES],
      'GET /budgets/': () => (fail ? [500, {}] : page([budget()])),
    })
    const user = userEvent.setup()
    renderPage()
    expect(await screen.findByText(/Could not load budgets/)).toBeInTheDocument()
    fail = false
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('heading', { name: 'Food' })).toBeInTheDocument()
  })
})
