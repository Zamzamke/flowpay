import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'

import { installFakeServer } from '../test/fakeServer'
import { currentMonth, shiftMonth } from '../utils/month'
import { DashboardPage } from './DashboardPage'

const DATA = {
  month: currentMonth(),
  total_income: '5000.00',
  total_expenses: '800.00',
  net: '4200.00',
  balance: '12450.50',
  spending_by_category: [
    { category_id: 2, category_name: 'Rent', total: '600.00' },
    { category_id: 3, category_name: 'Food', total: '200.00' },
  ],
  recent_transactions: [
    { id: 9, category: 2, category_name: 'Rent', amount: '600.00', type: 'expense',
      date: '2026-12-01', description: 'December rent', created_at: '' },
    { id: 8, category: 1, category_name: 'Salary', amount: '5000.00', type: 'income',
      date: '2026-11-30', description: '', created_at: '' },
  ],
}

// "Income" is both a stat label and a value in the Type column.
const statLabel = (text) => screen.findByText(text, { selector: '.stat-label' })

const EMPTY = {
  ...DATA,
  total_income: '0.00', total_expenses: '0.00', net: '0.00', balance: '0.00',
  spending_by_category: [], recent_transactions: [],
}

describe('DashboardPage', () => {
  let calls
  beforeEach(() => {
    calls = installFakeServer({ 'GET /dashboard/': () => [200, DATA] })
  })

  it('shows totals, category spending and recent transactions', async () => {
    render(<DashboardPage />)
    const income = (await statLabel('Income')).closest('.stat-tile')
    expect(within(income).getByText(/5.?000.00/)).toBeInTheDocument()
    const balance = (await statLabel('Balance')).closest('.stat-tile')
    expect(within(balance).getByText(/12.?450.50/)).toBeInTheDocument()

    const bars = screen.getAllByRole('listitem')
    expect(bars.map((li) => li.getAttribute('aria-label'))).toEqual([
      expect.stringMatching(/^Rent: 600.00, 75% of spending$/),
      expect.stringMatching(/^Food: 200.00, 25% of spending$/),
    ])

    const rows = screen.getAllByRole('row').slice(1)
    expect(within(rows[0]).getByText('December rent')).toBeInTheDocument()
    expect(within(rows[0]).getByText('Rent')).toBeInTheDocument()
    // No description: the category name stands in, shown once.
    expect(within(rows[1]).getAllByText('Salary')).toHaveLength(1)
    expect(within(rows[0]).getByText(/−600.00/)).toBeInTheDocument()
    expect(within(rows[1]).getByText(/\+5.?000.00/)).toBeInTheDocument()
  })

  it('requests the current month first', async () => {
    render(<DashboardPage />)
    await statLabel('Income')
    expect(calls[0].params).toEqual({ month: currentMonth() })
  })

  it('moves between months and to all time', async () => {
    const user = userEvent.setup()
    render(<DashboardPage />)
    await statLabel('Income')

    expect(screen.getByRole('button', { name: 'Next month' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Previous month' }))
    expect(calls.at(-1).params).toEqual({ month: shiftMonth(currentMonth(), -1) })

    await user.click(screen.getByRole('button', { name: 'All time' }))
    expect(calls.at(-1).params).toEqual({})
    expect(screen.getByRole('button', { name: 'This month' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('shows a tooltip on keyboard focus', async () => {
    const user = userEvent.setup()
    render(<DashboardPage />)
    await statLabel('Income')
    await user.tab() // previous-month button
    while (!document.activeElement.matches('li')) await user.tab()
    expect(screen.getByRole('tooltip')).toHaveTextContent(/600.00\s*Rent · 75% of spending/)
  })

  it('shows empty states', async () => {
    installFakeServer({ 'GET /dashboard/': () => [200, EMPTY] })
    render(<DashboardPage />)
    expect(await screen.findByText('No expenses in this period.')).toBeInTheDocument()
    expect(screen.getByText('No transactions yet.')).toBeInTheDocument()
  })

  it('shows an error with a retry', async () => {
    let attempts = 0
    installFakeServer({
      'GET /dashboard/': () => (++attempts === 1 ? [500, {}] : [200, DATA]),
    })
    const user = userEvent.setup()
    render(<DashboardPage />)
    await user.click(await screen.findByRole('button', { name: 'Try again' }))
    expect(await statLabel('Income')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})
