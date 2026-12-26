import { useCallback, useState } from 'react'
import type { GuideTopic } from '../../../shared/guides'
import type { Character, GameId, SourceState } from '../../../shared/types'
import { smoothly } from '../smoothly'
import { isCardGame } from '../../../shared/over-game'
import { CardsHelp } from './CardsHelp'
import { FarmingView } from './FarmingView'
import { SourceBadge } from './SourceBadge'
import { StageList, type StagePlace } from './StageList'
import { StageView } from './StageView'
import type { GuideData } from '../hooks'

type Part = 'campaign' | 'events' | 'farming'
const PARTS: { id: Part; label: string }[] = [
  { id: 'campaign', label: 'Campaign' },
  { id: 'events', label: 'Events' },
  { id: 'farming', label: 'Farming' }
]

/** The guides of a game as they were left. */
export interface GuidePlace {
  part: Part
  topic: GuideTopic
  stage: string | null
  lists: Record<'campaign' | 'events', StagePlace>
}
// Not a component, but the state this one starts from.
// eslint-disable-next-line react-refresh/only-export-components
export const newGuidePlace = (): GuidePlace => ({
  part: 'campaign',
  topic: 'premium',
  stage: null,
  lists: { campaign: { open: [], text: '', scroll: 0 }, events: { open: [], text: '', scroll: 0 } }
})

/** Mount again (key) for another game. What is kept draws nothing again. */
export function GuidesView({
  game,
  guides,
  sources,
  characters,
  owned,
  place,
  onKeep
}: {
  game: GameId
  guides: GuideData
  sources: SourceState[]
  characters: Character[]
  owned: Set<string>
  /** how the guides of this game were left */
  place: () => GuidePlace
  onKeep: (changed: Partial<GuidePlace>) => void
}): React.JSX.Element {
  const [part, setPart] = useState<Part>(() => (game === 'ak' ? place().part : 'farming'))
  const [stageId, setStageId] = useState(() => place().stage)
  const { stages: index } = guides
  const list = part === 'farming' ? null : part
  const listPlace = useCallback(() => place().lists[list ?? 'campaign'], [place, list])
  const keepList = useCallback(
    (changed: Partial<StagePlace>) => {
      const { lists } = place()
      const id = list ?? 'campaign'
      onKeep({ lists: { ...lists, [id]: { ...lists[id], ...changed } } })
    },
    [place, onKeep, list]
  )
  const go = (change: () => void): void => smoothly(change)
  const openStage = (id: string | null): void => {
    onKeep({ stage: id })
    go(() => setStageId(id))
  }
  const states = (...kinds: SourceState['kind'][]): SourceState[] =>
    sources.filter((s) => kinds.includes(s.kind))

  const group = index?.groups.find((g) => g.stages.some((s) => s.id === stageId))
  if (index && group && stageId)
    return (
      <StageView
        key={stageId}
        index={index}
        group={group}
        stageId={stageId}
        characters={characters}
        owned={owned}
        onOpen={openStage}
        onBack={() => openStage(null)}
      />
    )
  return (
    <section className="guides">
      {game === 'ak' && (
        <div className="guide-switch" role="group" aria-label="Guides">
          {PARTS.map((p) => (
            <button
              key={p.id}
              type="button"
              className="shell-button"
              aria-current={p.id === part ? 'true' : undefined}
              onClick={() => {
                onKeep({ part: p.id })
                go(() => setPart(p.id))
              }}
            >
              {p.label}
            </button>
          ))}
        </div>
      )}
      {window.overlay && isCardGame(game) && characters.length > 0 && (
        <CardsHelp game={game} characters={characters} />
      )}
      {states(...(list ? (['stages'] as const) : (['farming', 'materials'] as const))).map((s) => (
        <SourceBadge key={s.providerId} source={s} />
      ))}
      {list &&
        (index ? (
          <StageList
            key={list}
            index={index}
            events={list === 'events'}
            place={listPlace}
            onKeep={keepList}
            onOpen={openStage}
          />
        ) : (
          <p>No stages available yet.</p>
        ))}
      {!list && (
        <FarmingView
          guide={guides.farming}
          materials={guides.materials}
          index={index}
          firstTopic={() => place().topic}
          onTopic={(t) => onKeep({ topic: t })}
          onStage={openStage}
        />
      )}
    </section>
  )
}
