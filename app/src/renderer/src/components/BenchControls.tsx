import { useId } from 'react'

/** One of a list. */
export function Pick({
  label,
  value,
  options,
  onPick
}: {
  label: string
  value: string
  options: { id: string; name: string; group?: string }[]
  onPick: (id: string) => void
}): React.JSX.Element {
  const groups = [...new Set(options.map((o) => o.group))]
  const known = options.some((o) => o.id === value)
  const list = (group?: string): React.JSX.Element[] =>
    options
      .filter((o) => o.group === group)
      .map((o) => (
        <option key={o.id} value={o.id}>
          {o.name}
        </option>
      ))
  return (
    <label className="bench-field">
      <span>{label}</span>
      <select value={known ? value : ''} onChange={(e) => onPick(e.target.value)}>
        {!known && <option value="">None</option>}
        {groups.map((g) =>
          g ? (
            <optgroup key={g} label={g}>
              {list(g)}
            </optgroup>
          ) : (
            list(g)
          )
        )}
      </select>
    </label>
  )
}

/** A number typed in; what is out of the limits is brought back to them. */
export function Amount({
  label,
  value,
  min = 0,
  max,
  unit,
  onChange
}: {
  label: string
  value: number
  min?: number
  max: number
  unit?: string
  onChange: (n: number) => void
}): React.JSX.Element {
  return (
    <label className="bench-field">
      <span>{label}</span>
      <span className="bench-amount">
        <input
          type="number"
          inputMode="decimal"
          min={min}
          max={max}
          value={value}
          onChange={(e) => {
            const n = Number(e.target.value)
            if (Number.isFinite(n)) onChange(Math.min(max, Math.max(min, n)))
          }}
        />
        {unit}
      </span>
    </label>
  )
}

export function Stepper({
  label,
  less,
  more,
  value,
  onLess,
  onMore
}: {
  label: string
  less: string
  more: string
  value: string
  /** missing when it cannot go further */
  onLess?: () => void
  onMore?: () => void
}): React.JSX.Element {
  const id = useId()
  return (
    <div className="bench-step" role="group" aria-labelledby={id}>
      <span id={id}>{label}</span>
      <button type="button" aria-label={less} disabled={!onLess} onClick={onLess}>
        −
      </button>
      <output>{value}</output>
      <button type="button" aria-label={more} disabled={!onMore} onClick={onMore}>
        +
      </button>
    </div>
  )
}
