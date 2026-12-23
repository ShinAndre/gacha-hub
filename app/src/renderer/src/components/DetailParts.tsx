import type { Build, Character, ShowcaseCharacter } from '../../../shared/types'
import type { DetailProps } from '../themes/types'
import { elementName, pathName } from '../../../shared/elements'
import { BuildGate } from './BuildGate'
import { EquipPanel } from './EquipPanel'
import { RecommendedBuild } from './RecommendedBuild'
import { MemberIcon, Teams } from './Teams'
import { RankedNames } from './TierView'
import { MISSING, useOpenedHeading, usePortrait } from './themeHooks'

// Pieces of the character detail in the dark themes. Each theme arranges and styles them on its own (parts.css has the basics).
// Remount them (key) per character: portrait fallback, focus and the selected variant start over.

export function Portrait({ character }: { character: Character }): React.JSX.Element {
  const { src, onError } = usePortrait(character)
  return (
    <img
      className="part-portrait"
      data-game={character.game}
      src={src}
      alt={`Portrait of ${character.name}`}
      onError={onError}
    />
  )
}

/** Rarity marks, name, element, path, level, "Owned" and the active sets. */
export function Identity({
  character: c,
  showcase,
  owned,
  onToggleOwned,
  rankedAs,
  mark
}: Pick<DetailProps, 'character' | 'showcase' | 'owned' | 'onToggleOwned' | 'rankedAs'> & {
  mark: string
}): React.JSX.Element {
  const heading = useOpenedHeading()
  return (
    <div className="part-id">
      {c.rarity > 0 && (
        <p className="part-rarity" role="img" aria-label={`${c.rarity} stars`}>
          {mark.repeat(c.rarity)}
        </p>
      )}
      <h2 ref={heading} tabIndex={-1}>
        {c.name}
      </h2>
      <p className="part-facts">
        {c.element && <span className="part-element">{elementName(c.element, c.game)}</span>}
        {c.path && <span>{pathName(c.path, c.game)}</span>}
        {!c.element && !c.path && <span className="part-missing">{MISSING}</span>}
        {showcase && <span>{`Level ${showcase.level}, Eidolon ${showcase.rank}`}</span>}
      </p>
      <RankedNames rankedAs={rankedAs} />
      <button
        type="button"
        className="part-button part-own"
        aria-pressed={owned}
        onClick={onToggleOwned}
      >
        Owned
      </button>
      {showcase &&
        (showcase.sets.length > 0 ? (
          <ul className="part-sets" aria-label="Active sets">
            {showcase.sets.map((s) => (
              <li key={s.name}>{`${s.name} (${s.num})`}</li>
            ))}
          </ul>
        ) : (
          <p className="part-dim">
            Active sets: <span className="part-missing">{MISSING}</span>
          </p>
        ))}
    </div>
  )
}

/** Worn light cone, final stats, relics and traces. */
export function OwnEquipment({
  showcase,
  build,
  relicLayout
}: {
  showcase: ShowcaseCharacter
  build: Build | null
  relicLayout: 'list' | 'table'
}): React.JSX.Element {
  return (
    <section className="part-equip" aria-label="Your equipment">
      <EquipPanel character={showcase} recommended={build} relicLayout={relicLayout} embedded />
    </section>
  )
}

const gateClasses = {
  loading: 'part-box part-dim',
  missing: 'part-box part-build-missing',
  reason: 'part-dim',
  button: 'part-button'
}
const buildClasses = {
  section: 'part-box part-build',
  switch: 'part-switch',
  rows: 'part-rows',
  missing: 'part-missing',
  summary: 'part-summary',
  button: 'part-button'
}
const teamClasses = {
  section: 'part-box part-teams',
  missing: 'part-missing',
  list: 'part-team-list',
  roster: 'part-roster',
  ok: 'part-ok',
  warn: 'part-warn'
}

/** Recommended build, or why there is none. */
export function BuildPart({
  character,
  build,
  buildState
}: Pick<DetailProps, 'character' | 'build' | 'buildState'>): React.JSX.Element {
  return (
    <BuildGate character={character} build={build} buildState={buildState} classes={gateClasses}>
      {(b) => <RecommendedBuild build={b} buildState={buildState} classes={buildClasses} />}
    </BuildGate>
  )
}

export function TeamsPart({
  build,
  buildState,
  characters,
  ownedSet
}: Pick<DetailProps, 'build' | 'buildState' | 'characters' | 'ownedSet'>): React.JSX.Element | null {
  if (!build) return null
  return (
    <Teams
      build={build}
      buildState={buildState}
      characters={characters}
      ownedSet={ownedSet}
      classes={teamClasses}
      renderMember={MemberIcon}
    />
  )
}
