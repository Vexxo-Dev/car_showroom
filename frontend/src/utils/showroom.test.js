import { describe, expect, it } from 'vitest'
import { formatDateTime } from './format'
import { inputHour, showroom, toShowroomInput, zoneLabel } from './showroom'

// Tests run with TZ=America/New_York (see vite.config.js) while the showroom is in Cairo.
describe('showroom time zone helpers', () => {
  it('converts an instant to showroom wall-clock time, not the device time', () => {
    expect(new Date('2027-01-15T08:00:00Z').getHours()).toBe(3) // device (New York)
    expect(toShowroomInput('2027-01-15T08:00:00Z')).toBe('2027-01-15T10:00') // Cairo, UTC+2
  })

  it('formats appointment times in showroom time', () => {
    expect(formatDateTime('2027-01-15T08:00:00Z')).toContain('10:00')
  })

  it('reads the hour of a datetime-local value', () => {
    expect(inputHour('2027-01-15T19:45')).toBe(19)
  })

  it('labels the zone for users', () => {
    expect(showroom.timeZone).toBe('Africa/Cairo')
    expect(zoneLabel()).toBe('Cairo time')
  })
})
