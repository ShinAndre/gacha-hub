export function SearchField({
  text,
  onChange,
  found,
  where = ''
}: {
  text: string
  onChange: (text: string) => void
  found: number
  /** added to what is said when nobody is found, such as " in this list" */
  where?: string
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
        {found === 0 && text.trim() ? `No character matches “${text.trim()}”${where}.` : ''}
      </p>
    </div>
  )
}
