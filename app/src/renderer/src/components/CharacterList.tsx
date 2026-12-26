import type { ComponentType } from 'react'
import { CATEGORIES, type Category } from '../../../shared/roles'
import type { Character } from '../../../shared/types'
import type { GridProps, KeptScroll as Kept } from '../themes/types'
import { KeptScroll } from './KeptScroll'
import { SearchField } from './SearchField'
import './character-list.css'

const SORTS = {
  source: 'Default',
  name: 'Alphabetical, A to Z',
  reverse: 'Alphabetical, Z to A',
  category: 'Category',
  rarity: 'Rarity'
}
type Sort = keyof typeof SORTS
/** What is chosen above the list. No category: all of them. */
export interface ListChoice {
  categories: readonly Shown[]
  sort: Sort
}
const NOT_LISTED = 'Not listed'
type Shown = Category | typeof NOT_LISTED
const ALL: Shown[] = [...CATEGORIES, NOT_LISTED]

const byName = (a: Character, b: Character): number => a.name.localeCompare(b.name, 'en')

/** The characters of a game with what narrows and orders them, the same above the list of every theme. */
export function CharacterList({
  characters,
  found,
  categories,
  search,
  onSearch,
  choice,
  onChoice,
  kept,
  onKeep,
  Grid,
  owned,
  onOpen
}: {
  characters: Character[]
  /** those the search finds */
  found: Character[]
  categories: ReadonlyMap<string, Category[]>
  search: string
  onSearch: (text: string) => void
  choice: ListChoice
  onChoice: (choice: ListChoice) => void
  kept?: Kept
  onKeep: (scroll: Kept) => void
  Grid: ComponentType<GridProps>
} & Omit<GridProps, 'characters'>): React.JSX.Element {
  const { sort, categories: picked } = choice
  const of = (c: Character): Shown[] => {
    const own = categories.get(c.id) ?? []
    return own.length > 0 ? own : [NOT_LISTED]
  }
  // the buttons are those of the whole game, or they would come and go while one writes
  const all = characters.map(of)
  const buttons = ALL.filter((s) => all.some((own) => own.includes(s)))
  // where no source says it there is nothing to choose
  const useful = buttons.some((s) => s !== NOT_LISTED)
  const active = useful ? picked.filter((s) => buttons.includes(s)) : []
  const shown =
    active.length > 0 ? found.filter((c) => of(c).some((s) => active.includes(s))) : found
  const sorts = (Object.keys(SORTS) as Sort[]).filter(
    (s) =>
      (s !== 'category' || useful) &&
      (s !== 'rarity' || new Set(characters.map((c) => c.rarity)).size > 1)
  )
  const by = sorts.includes(sort) ? sort : 'source'
  const sorted =
    by === 'name'
      ? [...shown].sort(byName)
      : by === 'reverse'
        ? [...shown].sort((a, b) => byName(b, a))
        : by === 'rarity'
          ? [...shown].sort((a, b) => b.rarity - a.rarity || byName(a, b))
          : shown
  // a character with more categories is under the first of those asked for
  const groupOf = (c: Character): Shown => {
    const own = of(c)
    return own.find((s) => active.includes(s)) ?? own[0]
  }
  const groups =
    by === 'category'
      ? buttons.map((s) => ({ s, of: sorted.filter((c) => groupOf(c) === s) }))
      : null

  return (
    <>
      <div className="list-tools">
        <SearchField text={search} onChange={onSearch} found={found.length} />
        {characters.length > 1 && (
          <label className="list-sort">
            Sort by
            <select
              value={by}
              onChange={(e) => onChoice({ ...choice, sort: e.target.value as Sort })}
            >
              {sorts.map((s) => (
                <option key={s} value={s}>
                  {SORTS[s]}
                </option>
              ))}
            </select>
          </label>
        )}
        {useful && (
          <div className="list-filters" role="group" aria-label="Categories">
            {buttons.map((s) => {
              const on = active.includes(s)
              return (
                <button
                  key={s}
                  type="button"
                  aria-pressed={on}
                  onClick={() =>
                    onChoice({
                      ...choice,
                      categories: on ? active.filter((a) => a !== s) : [...active, s]
                    })
                  }
                >
                  {s} <small>{all.filter((own) => own.includes(s)).length}</small>
                </button>
              )
            })}
            {active.length > 0 && (
              <button
                type="button"
                className="list-all"
                onClick={() => onChoice({ ...choice, categories: [] })}
              >
                Show all
              </button>
            )}
          </div>
        )}
        {/* always there: screen readers announce only what changes inside it */}
        <p role="status" className="list-none">
          {shown.length === 0 && found.length > 0
            ? 'No character of these categories matches.'
            : ''}
        </p>
      </div>
      <KeptScroll
        ready={characters.length > 0}
        kept={kept}
        onKeep={onKeep}
        // another choice is another list
        text={[search, by, ...active].join('|')}
      >
        {groups ? (
          groups.map(
            (g) =>
              g.of.length > 0 && (
                <section key={g.s} className="list-group" aria-label={g.s}>
                  <h2>
                    {g.s} <small>{g.of.length}</small>
                  </h2>
                  <Grid characters={g.of} owned={owned} onOpen={onOpen} />
                </section>
              )
          )
        ) : (
          <Grid characters={sorted} owned={owned} onOpen={onOpen} />
        )}
      </KeptScroll>
    </>
  )
}
