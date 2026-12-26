import { GAME_DATA } from './game-data'
import { characterFinder, normalizeName } from './names'
import type { Character } from './types'

/** An animation of a skill: a GIF, or the `layers.json` that tells how to play a video in planes (LayeredClip.tsx). */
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
  /** its own page at the source, when it has one */
  url?: string
  clips: SkillClip[]
}

/** A video of YouTube with the skills of a character in use. */
export interface SkillVideo {
  id: string
  /** the channel */
  by: string
  official: boolean
  /** seconds, when only a part of the video is about the character */
  start?: number
  end?: number
}

/** What a source has about the skills of one character. */
export interface SkillEntry {
  /** name of the character as the source writes it */
  name: string
  /** id of the character, when the app itself knows whose they are */
  character?: string
  /** page of the source */
  url: string
  skills: Skill[]
  /** next to the animations, or in place of them for the games that have none; the best first */
  videos?: SkillVideo[]
  /** when its page was read, for a source with a page for every character */
  readAt?: string
}

export interface SkillBook {
  source: string
  entries: SkillEntry[]
  /** pages looked at to find new characters: the last one there is, and those before it that did not exist */
  pages?: { last: number; absent: number[] }
}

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
  const all = book.entries.filter((e) =>
    e.character ? e.character === character.id : find(e.name)?.character.id === character.id
  )
  // the videos of a player's playlist, known by their titles only, are for who has none that was looked at
  const chosen = all.some((e) => e.character && e.videos)
  const own = all.filter((e) => !chosen || e.character || !e.videos || e.videos[0]?.official)
  if (own.length > 1) {
    const videos = [...new Map(own.flatMap((e) => e.videos ?? []).map((v) => [v.id, v])).values()]
    const main = own.find((e) => e.skills.length) ?? own[0]
    return { ...main, name: character.name, videos }
  }
  if (own[0]) return own[0].character ? { ...own[0], name: character.name } : own[0]
  const name = normalizeName(character.name)
  // a video with a longer name is of another version of the character, which the roster does not have yet
  const longer = book.entries.filter(
    (e) => !e.videos && !find(e.name) && wordsOf(e.name).includes(name)
  )
  return longer.length === 1 ? longer[0] : null
}
