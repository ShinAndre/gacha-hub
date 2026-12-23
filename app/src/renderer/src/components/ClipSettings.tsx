import { GAMES } from '../../../shared/games'
import { CLIP_GAMES, clipUrls, type SkillBook } from '../../../shared/skills'
import { KNOWN_SOURCES } from '../../../shared/sources'
import type { GameId } from '../../../shared/types'
import type { Settings } from '../../../main/settings'
import { useClipProgress } from '../hooks'
import { useStore } from '../store'

/** Which games have the animations of their skills downloaded in advance, and how much room they take. */
export function ClipSettings({
  chosen,
  onUpdate
}: {
  chosen: GameId[]
  onUpdate: (patch: Partial<Settings>) => Promise<boolean>
}): React.JSX.Element {
  const { data } = useStore()
  const progress = useClipProgress()
  const sizeOf = (game: GameId): string => {
    const id = KNOWN_SOURCES[game]?.find((s) => s.kind === 'skills')?.id
    const book = id && (data[id] as SkillBook | undefined)
    if (!book) return ''
    const count = clipUrls(book).length
    const gb = (count * (CLIP_GAMES[game]?.averageMB ?? 0)) / 1000
    return ` (${count} animations, about ${gb.toFixed(1)} GB)`
  }
  const saved = progress && progress.done - progress.failed
  return (
    <>
      <h3>Skill animations</h3>
      <p>
        Download all of them in advance. The others are downloaded the first time you play them.
      </p>
      {(Object.keys(CLIP_GAMES) as GameId[]).map((game) => (
        <label className="setting-switch" key={game}>
          <input
            type="checkbox"
            checked={chosen.includes(game)}
            onChange={(e) =>
              void onUpdate({
                skillClips: [
                  ...chosen.filter((g) => g !== game),
                  ...(e.target.checked ? [game] : [])
                ]
              })
            }
          />{' '}
          {GAMES.find((g) => g.id === game)?.name}
          {sizeOf(game)}
        </label>
      ))}
      {progress && (
        <p className="setting-note">
          {saved} of {progress.total} downloaded
          {progress.done === progress.total &&
            progress.failed > 0 &&
            '. The missing ones are tried again at the next update'}
          .
        </p>
      )}
    </>
  )
}
