import { isAddedId, slugOf } from './added-id'
import { GAME_DATA } from './game-data'
import { GAMES } from './games'
import { costsSource } from './costs'
import { SKILLS_OF_ADDED, SKILLS_YOUTUBE } from './skills-label'
import { BUILD_SOURCES, KNOWN_SOURCES } from './sources'
import type { AddedGameId } from './types'

/** A game the person added in Settings. */
export interface AddedGame {
  id: AddedGameId
  name: string
  color: string
}

/** A game of the catalogue. */
export interface CatalogueGame {
  id: AddedGameId
  name: string
  icon: string
}

/** How far the reading of the build pages of a game has come. */
export interface BuildCount {
  /** build pages there are */
  pages: number
  /** the next one to read */
  next: number
  /** builds in those read this time */
  found: number
}

/** What was found about a game that is not there yet. */
export interface GamePreview {
  characters: number
  /** some of them, to recognise the game */
  samples: { name: string; icon: string }[]
  /** sources with a tier list */
  tiers: string[]
  /** sources with builds: of as many characters at most, see BuildCount */
  builds: { source: string; characters: number | null }[]
  codes: number | null
  guides: string[]
}

/**
 * Games gacha.gg has no characters of, and the site whose tier list names them. Looked at one by one: the pages of other
 * games on these sites may rank something else.
 */
export const ROSTER_ELSEWHERE: Record<string, 'Game8' | 'PocketGamer'> = {
  'digimon-up': 'Game8',
  'dissidia-duellum-final-fantasy': 'PocketGamer',
  'medabots-survivors': 'PocketGamer',
  'my-hero-academia-united-survival': 'PocketGamer'
}
/** Where the characters of a game come from. */
export const rosterLabel = (id: AddedGameId): string =>
  ['gacha.gg', ROSTER_ELSEWHERE[slugOf(id)]].filter(Boolean).join(' or ')

export const GACHAGG = 'https://www.gacha.gg'

/** gacha.gg grades from S to D; Game8 in a different way for each game. */
const GACHAGG_SCALE = { S: 5, A: 4, B: 3, C: 2, D: 1 }
const GAME8_SCALE = {
  SSS: 7,
  SS: 6,
  'S+': 5.5,
  S: 5,
  'A+': 4.5,
  A: 4,
  B: 3,
  C: 2,
  D: 1,
  E: 0,
  F: 0,
  T0: 6,
  'T0.5': 5.5,
  T1: 5,
  'T1.5': 4.5,
  T2: 4,
  'T2.5': 3.5,
  T3: 3,
  T4: 2,
  T5: 1
}

/**
 * Makes the lists of games and sources hold the games of the app and these ones. They are changed in place: whoever
 * reads them sees it. What is known of a game that was removed stays, for the work still going on about it.
 */
export function setAddedGames(games: AddedGame[]): void {
  const own = GAMES.filter((g) => !isAddedId(g.id))
  GAMES.splice(0, GAMES.length, ...own, ...games.map((g) => ({ ...g, implemented: true })))
  for (const { id } of games) {
    if (Object.hasOwn(GAME_DATA, id)) continue
    const site = `${GACHAGG}/${slugOf(id)}`
    KNOWN_SOURCES[id] = [
      { id: `${id}.characters`, kind: 'characters', label: rosterLabel(id) },
      { id: `${id}.tier.gachagg`, kind: 'tier', label: 'gacha.gg' },
      { id: `${id}.tier.game8`, kind: 'tier', label: 'Game8' },
      ...(ROSTER_ELSEWHERE[slugOf(id)] === 'PocketGamer'
        ? [{ id: `${id}.tier.pocketgamer`, kind: 'tier' as const, label: 'PocketGamer' }]
        : []),
      { id: `${id}.builds`, kind: 'build', label: 'gacha.gg and Game8 (builds)' },
      { id: `${id}.codes.gachagg`, kind: 'codes', label: 'gacha.gg' },
      { id: `${id}.codes.game8`, kind: 'codes', label: 'Game8' },
      { id: `${id}.banners.gachagg`, kind: 'banners', label: 'gacha.gg' },
      { id: `${id}.farming.game8`, kind: 'farming', label: 'Game8 (farming)' },
      { id: `${id}.farming.gachagg`, kind: 'farming', label: 'gacha.gg (guides)' },
      ...(SKILLS_OF_ADDED.has(slugOf(id))
        ? [{ id: `${id}.skills.youtube`, kind: 'skills' as const, label: SKILLS_YOUTUBE }]
        : []),
      costsSource(id)
    ]
    BUILD_SOURCES[id] = { index: `${id}.builds`, label: 'gacha.gg', url: `${site}/characters` }
    GAME_DATA[id] = {
      aliases: {},
      scales: {
        'gacha.gg': GACHAGG_SCALE,
        Game8: GAME8_SCALE,
        PocketGamer: { S: 5, A: 4, B: 3, C: 2, D: 1 }
      },
      account: false,
      redeem: { howTo: `${site}/codes` }
    }
  }
}
