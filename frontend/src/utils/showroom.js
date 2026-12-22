// Showroom settings (time zone + opening hours) loaded once from /api/public/config/.
// All appointment times are shown and entered in the showroom's local time, whatever
// time zone the visitor's or staff member's device uses.

export const showroom = { timeZone: 'Africa/Cairo', openingHour: 9, closingHour: 20, closedDays: ['friday'] }

export async function loadShowroomConfig() {
  try {
    const res = await fetch('/api/public/config/')
    if (!res.ok) return
    const c = await res.json()
    Object.assign(showroom, {
      timeZone: c.time_zone, openingHour: c.opening_hour, closingHour: c.closing_hour, closedDays: c.closed_days ?? showroom.closedDays,
    })
  } catch { /* keep defaults */ }
}

const pad = (n) => String(n).padStart(2, '0')

/** Wall-clock parts of `date` in the showroom time zone. */
export function showroomParts(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: showroom.timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(date)
  const get = (t) => Number(parts.find((p) => p.type === t).value)
  return { year: get('year'), month: get('month'), day: get('day'), hour: get('hour'), minute: get('minute') }
}

/** "YYYY-MM-DDTHH:MM" (for <input type="datetime-local">) in showroom time. */
export function toShowroomInput(value) {
  if (!value) return ''
  const p = showroomParts(new Date(value))
  return `${p.year}-${pad(p.month)}-${pad(p.day)}T${pad(p.hour)}:${pad(p.minute)}`
}

/** Showroom "now" shifted by `minutes`, as a datetime-local string. */
export function showroomNowInput(minutes = 0) {
  return toShowroomInput(new Date(Date.now() + minutes * 60000))
}

/** Hour (0-23) of a datetime-local string; the string itself is showroom time. */
export const inputHour = (value) => Number(value.slice(11, 13))

const DAY_NAMES = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']

/** Name of the weekly closing day a datetime-local string falls on (e.g. "Friday"), or null when open. */
export function closedDay(value) {
  const day = DAY_NAMES[new Date(`${value.slice(0, 10)}T00:00:00Z`).getUTCDay()]
  return showroom.closedDays.includes(day) ? day[0].toUpperCase() + day.slice(1) : null
}

/** Human label for the zone, e.g. "Cairo time". */
export const zoneLabel = () => `${showroom.timeZone.split('/').pop().replace(/_/g, ' ')} time`

export const hoursLabel = () => `${pad(showroom.openingHour)}:00 – ${pad(showroom.closingHour)}:00`
