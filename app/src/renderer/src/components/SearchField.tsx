export function SearchField({
  text,
  onChange,
  found
}: {
  text: string
  onChange: (text: string) => void
  found: number
}): React.JSX.Element {
  return (
    <div className="search">
      <input
        type="search"
        aria-label="Search characters"
        placeholder="Search characters"
        value={text}
        onChange={(e) => onChange(e.target.value)}
      />
      {/* always there: screen readers announce only what changes inside it */}
      <p role="status">
        {found === 0 && text.trim() ? `No character matches “${text.trim()}”.` : ''}
      </p>
    </div>
  )
}
