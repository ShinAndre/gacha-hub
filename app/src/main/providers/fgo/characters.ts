import { CharacterListSchema } from '../../../shared/schemas'
import type { Character } from '../../../shared/types'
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

export function toServants(servants: Servant[], ranked: Ranked[]): Character[] {
  const names = servantNames(servants)
  const known = new Map(ranked.map((r) => [r.number, r]))
  const list = servants.map((s): Character => {
    const { card, target } = known.get(s.collectionNo) ?? {}
    const role = target && ROLES[target]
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
      art: `${ATLAS_IMAGES}/NarrowFigure/${s.id}/${s.id}@0.png`,
      portrait: `${ATLAS_IMAGES}/CharaGraph/${s.id}/${s.id}a@1.png`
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
