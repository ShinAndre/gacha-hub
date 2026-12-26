import { useState } from 'react'
import { GACHAGG } from '../../../shared/added-games'
import { isAddedId, slugOf } from '../../../shared/added-id'
import { toImgUrl } from '../../../shared/imgUrl'
import { portraitUrl } from '../../../shared/portrait'
import type { Character, GameId } from '../../../shared/types'
import { useStore } from '../store'
import { GAME_ART } from './gameIcons'
import './game-cover.css'

interface Cover {
  src: string
  /** an advertisement of the game: its words must not be read among those of the page */
  banner?: true
  /** a character, on its own page */
  figure?: true
}
/** The covers a game may have, the best first. */
function coversOf(id: GameId): Cover[] {
  const file = GAME_ART[id]
  if (file) return [{ src: file }]
  if (!isAddedId(id)) return []
  const at = `${GACHAGG}/img/games/${slugOf(id)}`
  return [
    { src: toImgUrl(`${at}-hero.webp`) },
    { src: toImgUrl(`${at}-banner.webp`), banner: true }
  ]
}

/** Behind the page of a character there is the character, and the cover of its game if no picture of it loads. */
const behind = (id: GameId, character?: Character): Cover[] => [
  ...(character
    ? [...new Set([portraitUrl(character), character.art])].map((url) => ({
        src: toImgUrl(url),
        figure: true as const
      }))
    : []),
  ...coversOf(id)
]

/** What is behind the pages of a game: the character whose page is open, else the cover. */
export function PageCover({
  game,
  openId,
  picture
}: {
  game: GameId
  openId: string | null
  /** the figure picked for the open character, if not its first one */
  picture?: string
}): React.JSX.Element {
  const { sources, data } = useStore()
  const roster = Object.values(sources).find(
    (s) => s.kind === 'characters' && s.providerId.startsWith(`${game}.`)
  )
  const characters = roster && (data[roster.providerId] as Character[] | null)
  const open = openId === null ? undefined : characters?.find((c) => c.id === openId)
  return (
    <GameCover
      key={`${game}/${open?.id ?? ''}/${picture ?? ''}`}
      id={game}
      character={open && picture ? { ...open, portrait: picture } : open}
    />
  )
}

/**
 * The cover of the game on screen, faint behind its pages: a file of the app, or a picture of gacha.gg for the added
 * games. Without one there is just the colour of the theme. Remount (key) per game and character.
 */
export function GameCover({
  id,
  character
}: {
  id: GameId
  character?: Character
}): React.JSX.Element | null {
  const [tried, setTried] = useState(0)
  const [shown, setShown] = useState(false)
  const cover = behind(id, character).at(tried)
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
      data-figure={cover.figure}
      onLoad={() => setShown(true)}
      onError={() => setTried(tried + 1)}
    />
  )
}
