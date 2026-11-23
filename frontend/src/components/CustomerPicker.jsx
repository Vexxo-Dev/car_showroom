import { useEffect, useState } from 'react'
import { api } from '../api/client'

/** Search-as-you-type customer selector backed by /customers/lookup/. */
export default function CustomerPicker({ value, onChange, id, invalid, initialLabel = '' }) {
  const [query, setQuery] = useState('')
  const [options, setOptions] = useState([])
  const [label, setLabel] = useState(initialLabel)

  useEffect(() => { if (initialLabel) setLabel(initialLabel) }, [initialLabel])

  useEffect(() => {
    let alive = true
    const t = setTimeout(() => {
      api.get('/customers/lookup/', { search: query }).then((r) => alive && setOptions(r)).catch(() => {})
    }, 200)
    return () => { alive = false; clearTimeout(t) }
  }, [query])

  return (
    <div className="picker">
      <input id={id} type="search" placeholder={label || 'Search customers by name, email or phone…'} value={query}
        onChange={(e) => setQuery(e.target.value)} aria-invalid={invalid} aria-label="Search customers" />
      <select size={Math.min(5, Math.max(2, options.length))} value={value || ''} aria-label="Select customer"
        onChange={(e) => {
          const c = options.find((o) => String(o.id) === e.target.value)
          setLabel(c ? c.full_name : '')
          onChange(e.target.value ? Number(e.target.value) : null, c)
        }}>
        {options.map((c) => (
          <option key={c.id} value={c.id}>{c.full_name}{c.email ? ` — ${c.email}` : ''}{c.phone ? ` — ${c.phone}` : ''}</option>
        ))}
      </select>
      {value && label && <small className="muted">Selected: <b>{label}</b></small>}
    </div>
  )
}
