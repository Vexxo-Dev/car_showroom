import { formatPrice } from '../utils/format'

/** Minimal accessible SVG bar chart (no chart library needed). */
export default function BarChart({ data, valueKey = 'revenue', labelKey = 'label', format = formatPrice, height = 180 }) {
  if (!data?.length) return <p className="muted">No sales in this period.</p>
  const max = Math.max(...data.map((d) => Number(d[valueKey]) || 0), 1)
  const barW = 100 / data.length
  return (
    <figure className="bar-chart">
      <svg viewBox={`0 0 100 ${height / 2}`} preserveAspectRatio="none" role="img"
        aria-label={data.map((d) => `${d[labelKey]}: ${format(d[valueKey])}`).join(', ')}>
        {data.map((d, i) => {
          const h = ((Number(d[valueKey]) || 0) / max) * (height / 2 - 4)
          return (
            <rect key={d[labelKey]} x={i * barW + barW * 0.18} width={barW * 0.64} y={height / 2 - h} height={h} rx="0.8">
              <title>{`${d[labelKey]}: ${format(d[valueKey])}`}</title>
            </rect>
          )
        })}
      </svg>
      <figcaption className="bar-labels" style={{ gridTemplateColumns: `repeat(${data.length}, 1fr)` }}>
        {data.map((d) => (
          <span key={d[labelKey]}><b>{format(d[valueKey])}</b>{d[labelKey]}</span>
        ))}
      </figcaption>
    </figure>
  )
}
