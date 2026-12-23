import { useEffect, useState } from 'react'
import { GACHAGG } from '../../../shared/added-games'
import { isAddedId, slugOf } from '../../../shared/added-id'
import { initialsImage, toImgUrl } from '../../../shared/imgUrl'
import type { GameId } from '../../../shared/types'
import { GAME_ICONS } from './gameIcons'

const TRIES = 4
const AGAIN_MS = 30_000

/** The logo of a game, beside its name: a picture of the app for its own games, of gacha.gg for the added ones. */
export function GameIcon({ id, name }: { id: GameId; name: string }): React.JSX.Element {
  const [failed, setFailed] = useState(false)
  const [tries, setTries] = useState(1)
  // the menu stays there as long as the app: a moment without connection must not take the logo away for good
  useEffect(() => {
    if (!failed || tries >= TRIES) return
    const timer = setTimeout(() => {
      setTries(tries + 1)
      setFailed(false)
    }, AGAIN_MS)
    return () => clearTimeout(timer)
  }, [failed, tries])
  const remote = isAddedId(id) ? `${GACHAGG}/img/games/${slugOf(id)}-icon.webp` : null
  const src = remote === null ? GAME_ICONS[id] : toImgUrl(failed ? initialsImage(name) : remote)
  return (
    <img
      className="game-icon"
      data-game-icon={id}
      src={src}
      alt=""
      draggable={false}
      onError={() => setFailed(true)}
    />
  )
}
