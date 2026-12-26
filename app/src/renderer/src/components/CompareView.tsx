import type { TierList } from '../../../shared/types'
import type { TierProps } from '../themes/types'
import type { TierClasses } from './TierView'
import type { ComparedLevel, ComparedRow } from '../../../shared/compare'
import { toImgUrl } from '../../../shared/imgUrl'
import { Picture } from './Picture'
import { SourceBadge } from './SourceBadge'
import { Switch } from './Switch'
import { cardLabel, elementStyle, FAR_APART, type useComparison } from './themeHooks'

const levels = (n: number): string => `${n} ${n === 1 ? 'level' : 'levels'}`

/** Two lists without a mode in common: usually one overall list and one with a list per role. */
function wholeLists(lists: TierList[]): string {
  const care = "Each character's best role is used, so read these differences with care."
  const overall = lists.find((t) => t.modes.some((m) => m.mode === 'Overall'))
  const roles = lists.find((t) => t !== overall)
  return overall && roles
    ? `${overall.source} gives one overall level, ${roles.source} one per role. ${care}`
    : `The two sources rate different roles. ${care}`
}

function Level({
  level,
  missing
}: {
  level: ComparedLevel | null
  missing: string
}): React.JSX.Element {
  if (!level) return <span className="compare-none">{missing}</span>
  return (
    <>
      <span className="compare-level">{level.tier}</span>
      {level.mode && <small> {level.mode}</small>}
      {level.note && <small className="compare-note"> {level.note.join(', ')}</small>}
    </>
  )
}

function Gap({ gap }: Pick<ComparedRow, 'gap'>): React.JSX.Element {
  if (gap === null) return <span className="compare-none">Not compared</span>
  if (gap === 0) return <span className="compare-none">Same level</span>
  if (gap < 1) return <span className="compare-none">About the same</span>
  const text = `${levels(gap)} apart`
  return gap >= FAR_APART ? <strong className="compare-gap">{text}</strong> : <>{text}</>
}

function Name({
  row,
  owned,
  onOpen
}: {
  row: ComparedRow
  owned: boolean
  onOpen: (id: string) => void
}): React.JSX.Element {
  const c = row.character
  if (!c)
    return (
      <span className="compare-name">
        {row.sourceIcon ? (
          <img src={toImgUrl(row.sourceIcon)} alt="" loading="lazy" />
        ) : (
          <span className="compare-no-picture" />
        )}
        <span>{row.name}</span>
      </span>
    )
  return (
    <button
      type="button"
      className={`compare-name${owned ? '' : ' compare-not-owned'}`}
      style={elementStyle(c.element)}
      aria-label={cardLabel(c.name, owned)}
      data-character={c.id}
      onClick={() => onOpen(c.id)}
    >
      <Picture url={c.icon} shape="face" loading="lazy" />
      <span>{c.name}</span>
    </button>
  )
}

type Compared = NonNullable<ReturnType<typeof useComparison>>

/** Beside the switch between the sources: mode, "Only differences" and how many characters are left. */
export function CompareControls({
  compared: { modes, mode, setMode, onlyDifferences, setOnlyDifferences, rows },
  classes
}: {
  compared: Compared
  classes: Pick<TierClasses, 'switch' | 'version'>
}): React.JSX.Element {
  const far = rows.filter((r) => r.gap !== null && r.gap >= FAR_APART).length
  return (
    <>
      <Switch
        className={classes.switch}
        label="Mode"
        items={modes.length > 0 ? ['All', ...modes] : []}
        selected={mode ? modes.indexOf(mode) + 1 : 0}
        onSelect={(i) => setMode(modes[i - 1])}
      />
      <div className={classes.switch}>
        <button
          type="button"
          aria-pressed={onlyDifferences}
          onClick={() => setOnlyDifferences(!onlyDifferences)}
        >
          Only differences
        </button>
      </div>
      <span className={classes.version} role="status">
        {rows.length} {rows.length === 1 ? 'character' : 'characters'}, {far} rated {FAR_APART} or
        more levels apart
      </span>
    </>
  )
}

/** Two tier lists side by side, one row per character. Each level stays what its source says. */
export function CompareTable({
  compared: { lists, whole, scale, rows },
  sources,
  searching,
  owned,
  onOpen,
  classes
}: Pick<TierProps, 'sources' | 'owned' | 'onOpen'> & {
  compared: Compared
  /** the search field tells by itself when nobody is found */
  searching: boolean
  classes: Pick<TierClasses, 'version'>
}): React.JSX.Element {
  return (
    <>
      <table className="compare-table">
        <caption>
          {`${lists[0].source} and ${lists[1].source}, largest difference first. The scale behind the differences is Gacha Hub's own judgement, not the sources'.`}
          {scale && ` ${scale}`}
          {whole && ` ${wholeLists(lists)}`}
        </caption>
        <thead>
          <tr>
            <th scope="col">Character</th>
            {lists.map((t) => (
              <th key={t.source} scope="col">
                {t.source}
              </th>
            ))}
            <th scope="col">Difference</th>
          </tr>
          <tr className="compare-sources">
            <td />
            {lists.map((t, i) => (
              <td key={t.source}>
                {sources?.[i] && (
                  <SourceBadge source={sources[i]} sourceUpdated={t.sourceUpdated} />
                )}
                {t.version && <span className={classes.version}>Version {t.version}</span>}
              </td>
            ))}
            <td />
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <th scope="row">
                <Name row={r} owned={owned.has(r.id)} onOpen={onOpen} />
              </th>
              {r.levels.map((level, i) => (
                <td key={i}>
                  <Level level={level} missing={r.character ? 'Not rated' : 'Name not found'} />
                </td>
              ))}
              <td>
                <Gap gap={r.gap} />
                {r.why && <small className="compare-why"> ({r.why})</small>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length === 0 && !searching && <p>No character is rated a level or more apart.</p>}
    </>
  )
}
