import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'

import { installFakeServer } from '../test/fakeServer'
import { CategoriesPage } from './CategoriesPage'

const INITIAL = [
  { id: 1, name: 'Salary', type: 'income', created_at: '' },
  { id: 2, name: 'Food', type: 'expense', created_at: '' },
  { id: 3, name: 'Rent', type: 'expense', created_at: '' },
]

function renderPage() {
  return render(
    <MemoryRouter>
      <CategoriesPage />
    </MemoryRouter>,
  )
}

const column = (name) => screen.getByRole('region', { name })

describe('CategoriesPage', () => {
  it('lists categories under Income and Expense', async () => {
    installFakeServer({ 'GET /categories/': () => [200, INITIAL] })
    renderPage()
    await screen.findByText('Salary')
    expect(within(column('Income')).getAllByRole('listitem').map((li) => li.textContent))
      .toEqual([expect.stringContaining('Salary')])
    expect(within(column('Expense')).getAllByRole('listitem')).toHaveLength(2)
  })

  it('adds a category and keeps the chosen type for the next one', async () => {
    let rows = [...INITIAL]
    const calls = installFakeServer({
      'GET /categories/': () => [200, rows],
      'POST /categories/': (config) => {
        const body = JSON.parse(config.data)
        rows = [...rows, { id: 9, created_at: '', ...body }]
        return [201, rows.at(-1)]
      },
    })
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('Salary')
    await user.type(screen.getByLabelText('Name'), 'Freelance')
    await user.selectOptions(screen.getByLabelText('Type'), 'income')
    await user.click(screen.getByRole('button', { name: 'Add' }))

    expect(await within(column('Income')).findByText('Freelance')).toBeInTheDocument()
    expect(calls.find((c) => c.key === 'POST /categories/').data).toEqual({ name: 'Freelance', type: 'income' })
    expect(screen.getByLabelText('Name')).toHaveValue('')
    expect(screen.getByLabelText('Type')).toHaveValue('income')
  })

  it('shows the duplicate-name error from the backend', async () => {
    installFakeServer({
      'GET /categories/': () => [200, INITIAL],
      'POST /categories/': () => [400, { name: ['You already have an expense category with this name.'] }],
    })
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('Salary')
    await user.type(screen.getByLabelText('Name'), 'food')
    await user.click(screen.getByRole('button', { name: 'Add' }))
    expect(await screen.findByText('You already have an expense category with this name.')).toBeInTheDocument()
    expect(screen.getByLabelText('Name')).toHaveAttribute('aria-invalid', 'true')
  })

  it('deletes an unused category after confirmation', async () => {
    let rows = [...INITIAL]
    const calls = installFakeServer({
      'GET /categories/': () => [200, rows],
      'DELETE /categories/3/': () => {
        rows = rows.filter((c) => c.id !== 3)
        return [204, null]
      },
    })
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('button', { name: 'Delete Rent (expense)' }))
    await user.click(screen.getByRole('button', { name: 'No' }))
    expect(calls.some((c) => c.key.startsWith('DELETE'))).toBe(false)

    await user.click(screen.getByRole('button', { name: 'Delete Rent (expense)' }))
    await user.click(screen.getByRole('button', { name: 'Yes' }))
    await screen.findByRole('button', { name: 'Delete Food (expense)' })
    expect(screen.queryByText('Rent')).not.toBeInTheDocument()
  })

  it('explains why a category in use cannot be deleted', async () => {
    const message = 'This category is used by transactions or budgets and cannot be deleted. Reassign or delete those first.'
    installFakeServer({
      'GET /categories/': () => [200, INITIAL],
      'DELETE /categories/2/': () => [409, { detail: message }],
    })
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('button', { name: 'Delete Food (expense)' }))
    await user.click(screen.getByRole('button', { name: 'Yes' }))
    const row = screen.getByText('Food').closest('li')
    expect(await within(row).findByRole('alert')).toHaveTextContent(message)
    expect(screen.getByText('Food')).toBeInTheDocument()
  })

  it('sends only one delete while the first is still running', async () => {
    let finish
    const calls = installFakeServer({
      'GET /categories/': () => [200, INITIAL],
      'DELETE /categories/3/': () => new Promise((resolve) => { finish = () => resolve([204, null]) }),
    })
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('button', { name: 'Delete Rent (expense)' }))
    await user.click(screen.getByRole('button', { name: 'Yes' }))
    expect(screen.getByRole('button', { name: 'Yes' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'No' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Yes' }))
    finish()
    await screen.findByRole('button', { name: 'Delete Rent (expense)' })
    expect(calls.filter((c) => c.key.startsWith('DELETE'))).toHaveLength(1)
  })

  it('shows empty columns', async () => {
    installFakeServer({ 'GET /categories/': () => [200, []] })
    renderPage()
    expect(await screen.findByText('No income categories yet.')).toBeInTheDocument()
    expect(screen.getByText('No expense categories yet.')).toBeInTheDocument()
  })
})
