export function Tabs<T extends string>({
  tabs,
  current,
  onSelect
}: {
  tabs: { id: T; label: string }[]
  current: T
  onSelect: (t: T) => void
}): React.JSX.Element {
  return (
    <div role="tablist" className="tabs">
      {tabs.map((t) => (
        <button
          key={t.id}
          type="button"
          role="tab"
          aria-selected={t.id === current}
          onClick={() => onSelect(t.id)}
        >
          {t.label}
        </button>
      ))}
    </div>
  )
}
