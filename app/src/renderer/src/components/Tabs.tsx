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
    <div className="tabs">
      {tabs.map((t) => (
        <button
          key={t.id}
          type="button"
          aria-current={t.id === current ? 'true' : undefined}
          onClick={() => onSelect(t.id)}
        >
          {t.label}
        </button>
      ))}
    </div>
  )
}
