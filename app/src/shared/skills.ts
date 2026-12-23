import { GAME_DATA } from './game-data'
import { characterFinder, normalizeName } from './names'
import type { Character, GameId } from './types'

/** An animation of a skill: a GIF at the source. */
export interface SkillClip {
  url: string
  /** which move it shows, when the skill has several */
  note?: string
}

export interface Skill {
  name: string
  /** "Ultimate", "Basic Attack"...: the words of the game */
  type: string
  /** plain text, one line per paragraph */
  text: string
  icon?: string
  clips: SkillClip[]
}

/** What a source has about the skills of one character. */
export interface SkillEntry {
  /** name of the character as the source writes it */
  name: string
  /** page of the source */
  url: string
  skills: Skill[]
  /** YouTube id of the official video of its moves, for the games that have no animation for each skill */
  video?: string
  /** when its page was read, for a source with a page for every character */
  readAt?: string
}

export interface SkillBook {
  source: string
  entries: SkillEntry[]
  /** pages looked at to find new characters: the last one there is, and those before it that did not exist */
  pages?: { last: number; absent: number[] }
}

export interface ClipProgress {
  /** the failed ones too */
  done: number
  total: number
  failed: number
}

/** Games with an animation for each skill, and what one weighs on average (December 2026). */
export const CLIP_GAMES: Partial<Record<GameId, { averageMB: number }>> = {
  hsr: { averageMB: 5.3 },
  zzz: { averageMB: 14.3 }
}

export const clipUrls = (book: SkillBook): string[] => [
  ...new Set(book.entries.flatMap((e) => e.skills.flatMap((s) => s.clips.map((c) => c.url))))
]

const wordsOf = (name: string): string[] =>
  name
    .split(/[^\p{L}\p{N}\p{M}]+/u)
    .map(normalizeName)
    .filter(Boolean)

/**
 * The entry of a character. A source may write the name in full ("Ellen Joe" for Ellen): that is good only when a
 * single entry which is nobody else's has the name of the character among its words.
 */
export function skillsOf(
  character: Character,
  characters: Character[],
  book: SkillBook
): SkillEntry | null {
  const find = characterFinder(characters, GAME_DATA[character.game].aliases)
  const own = book.entries.find((e) => find(e.name)?.character.id === character.id)
  if (own) return own
  const name = normalizeName(character.name)
  const longer = book.entries.filter((e) => !find(e.name) && wordsOf(e.name).includes(name))
  return longer.length === 1 ? longer[0] : null
}
