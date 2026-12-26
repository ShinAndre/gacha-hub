import { CharacterListSchema } from '../../../shared/schemas'
import type { Character, Look } from '../../../shared/types'
import type { Provider } from '../types'
import {
  ATLAS_IMAGES,
  ATLAS_PAGE,
  className,
  readRanked,
  readServants,
  servantNames,
  type Ranked,
  type Servant
} from './data'

/** About three quarters of the Servants there were in December 2026. */
const MIN_SERVANTS = 317

const CARDS = ['Buster', 'Arts', 'Quick']
/** Whom the Noble Phantasm hits, which is what a Servant is chosen for. */
const ROLES: Record<string, string> = {
  aoe: 'DPS on all enemies',
  st: 'DPS on one enemy',
  support: 'Support'
}

/** The four Ascensions, then the costumes. */
const looksOf = ({ id, costume = {} }: Servant): Look[] => {
  const large = `${ATLAS_IMAGES}/CharaGraph`
  const small = `${ATLAS_IMAGES}/NarrowFigure`
  const ascension = (n: number, picture: string, narrow: string): Look => ({
    name: `Ascension ${n}`,
    picture: `${large}/${id}/${id}${picture}.png`,
    small: `${small}/${id}/${id}${narrow}.png`
  })
  return [
    ascension(1, 'a@1', '@0'),
    ascension(2, 'a@2', '@1'),
    ascension(3, 'b@1', '@2'),
    ascension(4, 'b@2', '_2@0'),
    ...Object.entries(costume)
      .filter(([, { shortName }]) => shortName)
      .map(([of, { shortName }]) => ({
        name: shortName,
        picture: `${large}/${of}/${of}a.png`,
        small: `${small}/${of}/${of}@0.png`
      }))
  ]
}

export function toServants(servants: Servant[], ranked: Ranked[]): Character[] {
  const names = servantNames(servants)
  const known = new Map(ranked.map((r) => [r.number, r]))
  const list = servants.map((s): Character => {
    const { card, target } = known.get(s.collectionNo) ?? {}
    const role = target && ROLES[target]
    const looks = looksOf(s)
    return {
      id: String(s.collectionNo),
      game: 'fgo',
      name: names.get(s.collectionNo)!,
      rarity: s.rarity,
      ...(card && CARDS.includes(card) ? { element: card } : {}),
      path: className(s.className),
      ...(role ? { role } : {}),
      icon: s.face,
      // the site is slow, and the whole card weighs half a MB: that one is for the page of the Servant
      art: looks[0].small,
      portrait: looks[0].picture,
      looks
    }
  })
  if (list.length < MIN_SERVANTS)
    throw new Error(`Atlas Academy: ${list.length} Servants (format changed?)`)
  return list.sort((a, b) => a.name.localeCompare(b.name, 'en'))
}

export const fgoCharacters: Provider<Character[]> = {
  id: 'fgo.characters',
  game: 'fgo',
  kind: 'characters',
  label: 'Atlas Academy and GamePress',
  sourceUrl: ATLAS_PAGE,
  schema: CharacterListSchema,
  fetch: async (_known, _note, saved) => {
    const [servants, ranked] = await Promise.all([
      readServants(),
      readRanked().catch((e: unknown) => {
        console.error('fgo.characters: GamePress not read', e)
        return undefined
      })
    ])
    if (ranked) return toServants(servants, ranked)
    // the roster does not wait for what GamePress adds to it: that of the last time stays
    const before = new Map(((await saved?.()) ?? []).map((c) => [c.id, c]))
    return toServants(servants, []).map((c) => {
      const { element, role } = before.get(c.id) ?? {}
      return { ...c, ...(element ? { element } : {}), ...(role ? { role } : {}) }
    })
  }
}
