import { useState } from 'react'
import { GACHAGG } from '../../../shared/added-games'
import { isAddedId, slugOf } from '../../../shared/added-id'
import { toImgUrl } from '../../../shared/imgUrl'
import type { GameId } from '../../../shared/types'
import { GAME_ART, GAME_COVERS } from './gameIcons'
import './game-cover.css'

interface Cover {
  src: string
  /** an advertisement of the game: its words must not be read among those of the page */
  banner?: true
}
/** The covers a game may have, the best first. */
function coversOf(id: GameId): Cover[] {
  const file = GAME_ART[id] ?? GAME_COVERS[id]
  if (file) return [{ src: file }]
  if (!isAddedId(id)) return []
  const at = `${GACHAGG}/img/games/${slugOf(id)}`
  return [
    { src: toImgUrl(`${at}-hero.webp`) },
    { src: toImgUrl(`${at}-banner.webp`), banner: true }
  ]
}

/**
 * The cover of the game on screen, faint behind its pages: a file of the app, or a picture of gacha.gg for the added
 * games. Without one there is just the colour of the theme. Remount (key) per game.
 */
export function GameCover({ id }: { id: GameId }): React.JSX.Element | null {
  const [tried, setTried] = useState(0)
  const [shown, setShown] = useState(false)
  const cover = coversOf(id).at(tried)
  if (!cover) return null
  return (
    <img
      className="game-cover"
      src={cover.src}
      alt=""
      decoding="async"
      draggable={false}
      data-shown={shown || undefined}
      data-banner={cover.banner}
      onLoad={() => setShown(true)}
      onError={() => setTried(tried + 1)}
    />
  )
}
