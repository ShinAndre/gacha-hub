import { useCallback, useMemo, type ReactNode } from 'react'
import type { Character, TierList } from '../../../shared/types'
import type { DetailProps, KeptScroll, TierProps } from '../themes/types'
import { toImgUrl } from '../../../shared/imgUrl'
import { OTHER_TIER } from '../../../shared/tiers'
import { reviewOf, type Review } from '../../../shared/review'
import { CompareControls, CompareTable } from './CompareView'
import { nameSearch } from '../../../shared/names'
import { SearchField } from './SearchField'
import { SourceBadge } from './SourceBadge'
import { Switch } from './Switch'
import './character-list.css'
import './tier-trial.css'
import { useComparison, useKeptScroll, useTierView } from './themeHooks'

export interface TierClasses {
  root: string
  head: string
  switch: string
  version: string
  row: string
  /** added to `row` for "Other", the tiers the source did not declare */
  other?: string
  /** added to `row` for "Not rated yet" */
  unrated: string
  label: string
  /** entry the app could not match to a character */
  unmatched: string
  unmatchedName?: string
}

/** Tier list: source and mode switches, one row per tier, "Not rated yet", or two sources side by side. The theme draws each character. */
export function TierView({
  tiers,
  sources,
  characters,
  owned,
  onOpen,
  kept,
  onKeep,
  search = '',
  onSearch,
  classes,
  renderCharacter
}: TierProps & {
  classes: TierClasses
  /** `note`: tier given by the other source when they disagree; `rankedAs`: see RankedAs */
  renderCharacter: (c: Character, note?: string, rankedAs?: string[]) => ReactNode
}): React.JSX.Element | null {
  const view = useTierView(tiers, sources, characters, kept, onKeep)
  const comparison = useComparison(tiers, characters, kept, onKeep)
  const keepScroll = useCallback((scroll: KeptScroll) => onKeep?.({ scroll }), [onKeep])
  const root = useKeptScroll({
    ready: view !== null,
    kept: kept?.scroll,
    onKeep: keepScroll,
    text: search
  })
  if (!view) return null
  const {
    list,
    sourceIndex,
    modeIndex,
    rows: allRows,
    byId,
    noteFor,
    unrated: allUnrated,
    state,
    selectSource,
    selectMode
  } = view
  const matches = nameSearch(search)
  /** `others`: what else the source calls it, a costume for example */
  const isFound = (c: Character | null | undefined, others: string[] = []): boolean =>
    !matches || matches([...(c ? [c.name, ...(c.aliases ?? [])] : []), ...others])
  const rows = allRows
    .map((r) => ({
      ...r,
      entries: r.entries.filter((e) =>
        isFound(e.characterId ? byId.get(e.characterId) : null, [e.sourceName, ...(e.note ?? [])])
      )
    }))
    .filter((r) => !matches || r.entries.length > 0)
  const unrated = allUnrated.filter((c) => isFound(c))
  const compared = comparison?.comparing
    ? {
        ...comparison,
        rows: comparison.rows.filter((r) => isFound(r.character, [r.name]))
      }
    : null
  const notRated = list.experimental ? 'Not calculated' : 'Not rated yet'
  const found = compared
    ? compared.rows.length
    : rows.reduce((n, r) => n + r.entries.length, unrated.length)
  const head = (
    <>
      {onSearch && (
        <div className="list-tools">
          <SearchField text={search} onChange={onSearch} found={found} where=" in this list" />
        </div>
      )}
      <div className={classes.head}>
        <Switch
          className={classes.switch}
          label="Source"
          items={[...tiers.map((t) => t.source), ...(comparison ? ['Compare'] : [])]}
          selected={compared ? tiers.length : sourceIndex}
          onSelect={(i) => {
            comparison?.setComparing(i === tiers.length)
            if (i < tiers.length) selectSource(i)
          }}
        />
        {compared ? (
          <CompareControls compared={compared} classes={classes} />
        ) : (
          <>
            <Switch
              className={classes.switch}
              label="Mode"
              items={list.modes.map((m) => m.mode)}
              selected={modeIndex}
              onSelect={selectMode}
            />
            {state && <SourceBadge source={state} sourceUpdated={list.sourceUpdated} />}
            {list.version && <span className={classes.version}>Version {list.version}</span>}
          </>
        )}
      </div>
    </>
  )
  if (compared)
    return (
      <div className={classes.root} ref={root}>
        {head}
        <CompareTable
          compared={compared}
          sources={sources}
          searching={matches !== null}
          owned={owned}
          onOpen={onOpen}
          classes={classes}
        />
      </div>
    )
  return (
    <div className={classes.root} ref={root}>
      {head}
      {list.experimental && <About list={list} tiers={tiers} />}
      {rows.map(({ tier, entries }) => (
        <section
          key={tier}
          className={
            tier === OTHER_TIER && classes.other ? `${classes.row} ${classes.other}` : classes.row
          }
          aria-label={`Tier ${tier}`}
        >
          <h3 className={classes.label}>{tier}</h3>
          <ul>
            {entries.map((e, i) => {
              const c = e.characterId ? byId.get(e.characterId) : undefined
              return (
                <li key={`${e.sourceName}-${i}`} className={e.doubt ? 'tier-doubted' : undefined}>
                  {c ? (
                    renderCharacter(c, noteFor(c.id), e.note)
                  ) : (
                    <span className={classes.unmatched}>
                      {e.sourceIcon && <img src={toImgUrl(e.sourceIcon)} alt="" loading="lazy" />}
                      <span className={classes.unmatchedName}>{e.sourceName}</span>
                    </span>
                  )}
                  {e.doubt && (
                    <span className="tier-doubt" title={e.doubt}>
                      Rough estimate
                    </span>
                  )}
                </li>
              )
            })}
          </ul>
        </section>
      ))}
      {unrated.length > 0 && (
        <section className={`${classes.row} ${classes.unrated}`} aria-label={notRated}>
          <h3 className={classes.label}>{notRated}</h3>
          <ul>
            {unrated.map((c) => (
              <li key={c.id}>{renderCharacter(c)}</li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}

/** How a list of the app is made and what it does not know. */
function About({ list, tiers }: { list: TierList; tiers: TierList[] }): React.JSX.Element {
  const reviews = useMemo(() => reviewOf(list, tiers), [list, tiers])
  const doubts = new Map<string, Set<string>>()
  for (const { doubt, sourceName } of list.modes.flatMap((m) => m.entries))
    if (doubt) doubts.set(doubt, (doubts.get(doubt) ?? new Set()).add(sourceName))
  return (
    <details className="tier-about">
      <summary>How this list is calculated</summary>
      {list.experimental?.about.map((l) => (
        <p key={l}>{l}</p>
      ))}
      {doubts.size > 0 && (
        <>
          <p>Rough estimates:</p>
          <ul>
            {[...doubts].map(([why, names]) => (
              <li key={why}>
                {[...names].join(', ')}. {why}
              </li>
            ))}
          </ul>
        </>
      )}
      {list.experimental?.checks && (
        <>
          <p>Since the last calculation:</p>
          <ul>
            {list.experimental.checks.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </>
      )}
      {reviews.length > 0 && <Reviews reviews={reviews} />}
    </details>
  )
}

/** Where the published lists see it otherwise: only to find mistakes, they are not part of the score. */
function Reviews({ reviews }: { reviews: Review[] }): React.JSX.Element {
  return (
    <>
      <p>
        Next to the published lists, which are not part of the score. How often two characters are
        in the same order:
      </p>
      <ul>
        {reviews.map((r) => (
          <li key={r.mode}>
            {r.mode}: {Math.round(r.agreement * 100)}% ({r.compared} characters).
          </li>
        ))}
      </ul>
      {reviews.some((r) => r.strays.length > 0) && (
        <>
          <p>To check, far from the published lists:</p>
          <ul>
            {reviews.flatMap((r) =>
              r.strays.map((s) => (
                <li key={`${r.mode}-${s.id}`}>
                  {s.name} ({r.mode}): {s.tier} here,{' '}
                  {s.others.map((o) => `${o.tier} on ${o.source}`).join(', ')}.
                </li>
              ))
            )}
          </ul>
        </>
      )}
    </>
  )
}

/**
 * What the source ranks (a costume, for example), on one line under the name of the character: the first name, which
 * may be cut, and how many more there are. The tooltip has them all.
 */
export function RankedAs({ names }: { names?: string[] }): React.JSX.Element | null {
  if (!names?.length) return null
  return (
    <small className="ranked-as" title={names.join(', ')}>
      <span>
        <span className="ranked-as-name">{names[0]}</span>
        {names.length > 1 && (
          <>
            {' '}
            <span className="ranked-as-more">+{names.length - 1}</span>
          </>
        )}
      </span>
    </small>
  )
}

/** The same on the page of the character, where it is written out for each source. */
export function RankedNames({
  rankedAs = []
}: Pick<DetailProps, 'rankedAs'>): React.JSX.Element | null {
  if (rankedAs.length === 0) return null
  return (
    <div className="ranked-names">
      {rankedAs.map(({ source, names }) => (
        <p key={source}>
          In the {source} tier list: <span>{names.join(', ')}</span>
        </p>
      ))}
    </div>
  )
}

/** Marker on a character the sources rate very differently. */
export function DisagreementNote({
  note,
  className
}: {
  note?: string
  className: string
}): React.JSX.Element | null {
  if (!note) return null
  return (
    <span className={className} title="The sources disagree">
      {note}
    </span>
  )
}
