/** Row of toggle buttons, one pressed. Renders nothing when there is no choice to make. */
export function Switch({
  label,
  items,
  selected,
  onSelect,
  className
}: {
  /** accessible name of the group */
  label: string
  items: string[]
  selected: number
  onSelect: (i: number) => void
  className: string
}): React.JSX.Element | null {
  if (items.length < 2) return null
  return (
    <div className={className} role="group" aria-label={label}>
      {items.map((name, i) => (
        <button
          key={`${name}-${i}`}
          type="button"
          aria-pressed={i === selected}
          onClick={() => onSelect(i)}
        >
          {name}
        </button>
      ))}
    </div>
  )
}
