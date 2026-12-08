import { describe, expect, it } from 'vitest'

import { formatDate, formatMoney } from './format'
import { currentMonth, shiftMonth } from './month'

describe('formatMoney', () => {
  it('keeps exact decimals from API strings', () => {
    // As a float, 0.1 + 0.2 style errors would show up in large values.
    expect(formatMoney('1234567890.15')).toMatch(/1.?234.?567.?890.15/)
    expect(formatMoney('0.10')).toMatch(/0.10$/)
    expect(formatMoney('-620.00')).toMatch(/620.00/)
  })
})

describe('formatDate', () => {
  it('does not shift the day across time zones', () => {
    expect(formatDate('2026-12-01')).toMatch(/1/)
    expect(formatDate('2026-12-01')).not.toMatch(/30/)
  })
})

describe('month helpers', () => {
  it('formats the current month', () => {
    expect(currentMonth(new Date(2026, 0, 31))).toBe('2026-01')
  })

  it('moves across year boundaries', () => {
    expect(shiftMonth('2026-01', -1)).toBe('2025-12')
    expect(shiftMonth('2026-12', 1)).toBe('2027-01')
  })
})
