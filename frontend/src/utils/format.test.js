// File path: frontend/src/utils/format.test.js
import { describe, expect, it } from 'vitest'
import { formatDate, formatMileage, formatPrice, toISODate } from './format'

describe('format helpers', () => {
  it('formats prices and mileage', () => {
    expect(formatPrice('18500.00')).toBe('$18,500')
    expect(formatPrice(0)).toBe('$0')
    expect(formatMileage(24000)).toBe('24,000 km')
  })

  it('shows a dash when there is no value', () => {
    for (const empty of [null, undefined, '']) expect(formatPrice(empty)).toBe('—')
    expect(formatDate(null)).toBe('—')
  })

  it('does not move a date-only value to the previous day', () => {
    // Tests run in New York; parsing the value as UTC would show 30 Apr.
    expect(formatDate('2026-05-01')).toBe('01 May 2026')
    expect(toISODate(new Date(2026, 0, 5))).toBe('2026-01-05')
  })
})
