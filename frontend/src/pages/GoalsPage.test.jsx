import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { installFakeServer } from '../test/fakeServer'
import { formatDate } from '../utils/format'
import { GoalsPage } from './GoalsPage'

function goal(overrides) {
  return {
    id: 1,
    name: 'Holiday',
    target_amount: '1000.00',
    target_date: '2027-06-30',
    saved_amount: '250.00',
    remaining_amount: '750.00',
    percent_complete: 25,
    is_complete: false,
    created_at: '',
    ...overrides,
  }
}

const page = (results, extra = {}) => [200, { count: results.length, next: null, previous: null, results, ...extra }]

function renderPage(url = '/goals') {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <GoalsPage />
    </MemoryRouter>,
  )
}

const card = (name) => screen.getByRole('heading', { name, level: 2 }).closest('li')

describe('GoalsPage', () => {
  beforeEach(() => {
    // Fix "today" so the overdue rule and default dates are predictable.
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 11, 8, 12))
  })
  afterEach(() => vi.useRealTimers())

  it('shows progress, reached and overdue goals with icon and label', async () => {
    installFakeServer({
      'GET /goals/': () =>
        page([
          goal(),
          goal({ id: 2, name: 'Bike', saved_amount: '600.00', target_amount: '500.00', remaining_amount: '0.00', percent_complete: 120, is_complete: true }),
          goal({ id: 3, name: 'Laptop', target_date: '2026-11-30' }),
          goal({ id: 4, name: 'Someday', target_date: null }),
        ]),
    })
    renderPage()
    await screen.findByRole('heading', { name: 'Holiday' })

    expect(within(card('Holiday')).getByText(/to go/)).toHaveTextContent(`750.00 to go by ${formatDate('2027-06-30')}`)
    expect(within(card('Holiday')).getByText(/of 1,000.00/)).toHaveTextContent('250.00 of 1,000.00 (25%)')

    expect(within(card('Bike')).getByText(/Goal reached/)).toBeInTheDocument()
    const bikeMeter = within(card('Bike')).getByRole('meter')
    expect(bikeMeter).toHaveAttribute('aria-valuenow', '100')
    expect(bikeMeter.firstChild).toHaveStyle({ width: '100%' })

    expect(within(card('Laptop')).getByText(/Target date passed/)).toHaveTextContent('Target date passed · 750.00 to go')
    expect(within(card('Someday')).getByText(/to go/)).toHaveTextContent(/^750.00 to go$/)
  })

  it('filters goals through the URL', async () => {
    const calls = installFakeServer({
      'GET /goals/': (config) => (config.params.status === 'completed' ? page([]) : page([goal()])),
    })
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    renderPage()
    await screen.findByRole('heading', { name: 'Holiday' })
    await user.click(screen.getByRole('button', { name: 'Reached' }))
    expect(await screen.findByText('No goals reached yet.')).toBeInTheDocument()
    expect(calls.at(-1).params).toEqual({ status: 'completed' })
    expect(screen.getByRole('button', { name: 'Reached' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('adds a goal, sending no date when the date is left empty', async () => {
    let rows = []
    const calls = installFakeServer({
      'GET /goals/': () => page(rows),
      'POST /goals/': (config) => {
        const body = JSON.parse(config.data)
        rows = [goal({ ...body, saved_amount: '0.00', remaining_amount: body.target_amount, percent_complete: 0 })]
        return [201, rows[0]]
      },
    })
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    renderPage()
    await screen.findByText(/No savings goals yet/)
    await user.click(screen.getByRole('button', { name: 'Add goal' }))
    await user.type(screen.getByLabelText('Name'), 'Emergency fund')
    await user.type(screen.getByLabelText('Target amount'), '5000')
    await user.click(screen.getAllByRole('button', { name: 'Add goal' }).at(-1))

    expect(await screen.findByRole('heading', { name: 'Emergency fund' })).toBeInTheDocument()
    expect(calls.find((c) => c.key === 'POST /goals/').data).toEqual({
      name: 'Emergency fund',
      target_amount: '5000',
      target_date: null,
    })
  })

  it('shows backend errors on the goal form', async () => {
    installFakeServer({
      'GET /goals/': () => page([]),
      'POST /goals/': () => [400, { name: ['You already have a goal with this name.'] }],
    })
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    renderPage()
    await screen.findByText(/No savings goals yet/)
    await user.click(screen.getByRole('button', { name: 'Add goal' }))
    await user.type(screen.getByLabelText('Name'), 'Holiday')
    await user.type(screen.getByLabelText('Target amount'), '10')
    await user.click(screen.getAllByRole('button', { name: 'Add goal' }).at(-1))
    expect(await screen.findByText('You already have a goal with this name.')).toBeInTheDocument()
    expect(screen.getByLabelText('Name')).toHaveAttribute('aria-invalid', 'true')
  })

  it('edits a goal with PATCH', async () => {
    let rows = [goal()]
    const calls = installFakeServer({
      'GET /goals/': () => page(rows),
      'PATCH /goals/1/': (config) => {
        rows = [goal({ ...JSON.parse(config.data) })]
        return [200, rows[0]]
      },
    })
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    renderPage()
    await screen.findByRole('heading', { name: 'Holiday' })
    await user.click(screen.getByRole('button', { name: 'Edit Holiday' }))
    expect(screen.getByLabelText('Target date (optional)')).toHaveValue('2027-06-30')
    const name = screen.getByLabelText('Name')
    await user.clear(name)
    await user.type(name, 'Japan trip')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))

    expect(await screen.findByRole('heading', { name: 'Japan trip' })).toBeInTheDocument()
    expect(calls.find((c) => c.key === 'PATCH /goals/1/').data).toEqual({
      name: 'Japan trip',
      target_amount: '1000.00',
      target_date: '2027-06-30',
    })
  })

  it('adds money with today as the default date', async () => {
    let rows = [goal()]
    const calls = installFakeServer({
      'GET /goals/': () => page(rows),
      'POST /goals/1/contributions/': () => {
        rows = [goal({ saved_amount: '350.00', remaining_amount: '650.00', percent_complete: 35 })]
        return [201, {}]
      },
    })
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    renderPage()
    await screen.findByRole('heading', { name: 'Holiday' })
    await user.click(within(card('Holiday')).getByRole('button', { name: 'Add money' }))
    const form = screen.getByRole('form', { name: 'Add money' })
    expect(within(form).getByLabelText('Date')).toHaveValue('2026-12-08')
    await user.type(within(form).getByLabelText('Amount'), '100')
    await user.type(within(form).getByLabelText('Note (optional)'), 'Pay day')
    await user.click(within(form).getByRole('button', { name: 'Add money' }))

    expect(await within(card('Holiday')).findByText(/650.00 to go/)).toBeInTheDocument()
    expect(screen.queryByRole('form', { name: 'Add money' })).not.toBeInTheDocument()
    expect(calls.find((c) => c.key === 'POST /goals/1/contributions/').data).toEqual({
      kind: 'deposit',
      amount: '100',
      date: '2026-12-08',
      note: 'Pay day',
    })
  })

  it('shows the backend limit when withdrawing too much', async () => {
    installFakeServer({
      'GET /goals/': () => page([goal()]),
      'POST /goals/1/contributions/': () => [400, { amount: ['You can withdraw at most 250.00 from this goal.'] }],
    })
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    renderPage()
    await screen.findByRole('heading', { name: 'Holiday' })
    await user.click(screen.getByRole('button', { name: 'Withdraw' }))
    const form = screen.getByRole('form', { name: 'Withdraw' })
    expect(within(form).getByText('Available: 250.00')).toBeInTheDocument()
    await user.type(within(form).getByLabelText('Amount'), '300')
    await user.click(within(form).getByRole('button', { name: 'Withdraw' }))
    expect(await screen.findByText('You can withdraw at most 250.00 from this goal.')).toBeInTheDocument()
  })

  it('disables Withdraw when nothing is saved', async () => {
    installFakeServer({ 'GET /goals/': () => page([goal({ saved_amount: '0.00', percent_complete: 0 })]) })
    renderPage()
    await screen.findByRole('heading', { name: 'Holiday' })
    expect(screen.getByRole('button', { name: 'Withdraw' })).toBeDisabled()
  })

  it('shows history and explains a blocked delete', async () => {
    installFakeServer({
      'GET /goals/': () => page([goal()]),
      'GET /goals/1/contributions/': () =>
        page([
          { id: 8, kind: 'withdrawal', amount: '50.00', date: '2026-12-05', note: '', created_at: '' },
          { id: 7, kind: 'deposit', amount: '300.00', date: '2026-12-01', note: 'Bonus', created_at: '' },
        ]),
      'DELETE /goals/1/contributions/7/': () => [409, { detail: 'Deleting this deposit would leave the goal with a negative balance.' }],
    })
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    renderPage()
    await screen.findByRole('heading', { name: 'Holiday' })
    await user.click(screen.getByRole('button', { name: 'History' }))
    const history = await screen.findByRole('region', { name: 'Holiday history' })
    await within(history).findByText('Bonus')
    expect(within(history).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      expect.stringContaining('−50.00 withdrawn'),
      expect.stringContaining('+300.00 added'),
    ])

    await user.click(within(history).getByRole('button', { name: `Delete deposit of 300.00 on ${formatDate('2026-12-01')}` }))
    await user.click(within(history).getByRole('button', { name: 'Yes' }))
    expect(await within(history).findByRole('alert')).toHaveTextContent('negative balance')
  })

  it('deletes a contribution and refreshes the goal, sending one request', async () => {
    let contributions = [{ id: 7, kind: 'deposit', amount: '250.00', date: '2026-12-01', note: '', created_at: '' }]
    let release
    const calls = installFakeServer({
      'GET /goals/': () =>
        page([contributions.length ? goal() : goal({ saved_amount: '0.00', remaining_amount: '1000.00', percent_complete: 0 })]),
      'GET /goals/1/contributions/': () => page(contributions),
      'DELETE /goals/1/contributions/7/': () =>
        new Promise((resolve) => {
          release = () => {
            contributions = []
            resolve([204, null])
          }
        }),
    })
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    renderPage()
    await screen.findByRole('heading', { name: 'Holiday' })
    await user.click(screen.getByRole('button', { name: 'History' }))
    const history = await screen.findByRole('region', { name: 'Holiday history' })
    await user.click(await within(history).findByRole('button', { name: /^Delete deposit/ }))
    const yes = within(history).getByRole('button', { name: 'Yes' })
    await user.click(yes)
    expect(yes).toBeDisabled()
    await user.click(yes)
    release()

    expect(await within(history).findByText('Nothing added yet.')).toBeInTheDocument()
    expect(await within(card('Holiday')).findByText(/1,000.00 to go/)).toBeInTheDocument()
    expect(calls.filter((c) => c.key === 'DELETE /goals/1/contributions/7/')).toHaveLength(1)
  })

  it('deletes a goal after confirmation', async () => {
    let rows = [goal()]
    installFakeServer({
      'GET /goals/': () => page(rows),
      'DELETE /goals/1/': () => {
        rows = []
        return [204, null]
      },
    })
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    renderPage()
    await screen.findByRole('heading', { name: 'Holiday' })
    await user.click(screen.getByRole('button', { name: 'Delete Holiday' }))
    expect(screen.getByText(/Delete this goal and its history\?/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Yes' }))
    expect(await screen.findByText(/No savings goals yet/)).toBeInTheDocument()
  })

  it('shows an error with a retry when goals fail to load', async () => {
    let fail = true
    installFakeServer({ 'GET /goals/': () => (fail ? [500, {}] : page([goal()])) })
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    renderPage()
    expect(await screen.findByText(/Could not load goals/)).toBeInTheDocument()
    fail = false
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('heading', { name: 'Holiday' })).toBeInTheDocument()
  })
})
