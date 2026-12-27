import { TierListSchema } from '../../../shared/schemas'
import type { TierEntry, TierList } from '../../../shared/types'
import { fetchBuffer } from '../../http'
import { BENCH_FILES, benchFile, type BenchFiles } from '../bench/hsr'
import { rankHsr, type Ranked, type RankedRole } from '../ranking/hsr'
import { DOUBTS, RELEASED } from '../ranking/hsr-kits'
import type { Provider } from '../types'
import { parseCharacters } from './characters'

/** Raised when the calculation changes: the saved list is made again. */
const VERSION = 2
const SOURCE = 'Gacha Hub'
const SOURCE_URL = 'https://github.com/Mar-7th/StarRailRes'
const MIN_ENTRIES = 60

/** Tiers, and the part of a role that is in each of them or higher. */
const TIERS: [tier: string, upTo: number][] = [
  ['SS', 0.1],
  ['S', 0.25],
  ['A', 0.45],
  ['B', 0.7],
  ['C', 0.9],
  ['D', 1]
]
const ROLES: RankedRole[] = ['DPS', 'Support', 'Healing and shields']

const ABOUT = [
  'Made by this app from the numbers in the game files, with no tier list of other sites. It is on trial: where it disagrees with the published lists, trust those first.',
  'DPS: damage to one, three and five enemies with the best equipment the app finds, at Eidolon 0, plus what the character adds to the team. Support: how much strong damage dealers gain. Healing and shields: HP restored and damage blocked.',
  'A small part of the score goes down with age. Each role is ranked on its own, and the tiers are shares of it: SS is the best tenth.',
  'Elation DMG uses the formula worked out by the community, because the files do not have it.',
  'Not calculated: supports and healers whose skills have not been read by hand yet. Fu Xuan takes damage in place of her team, which cannot be compared with healing.'
]
const UNREAD = 'New: how it is played has not been read by hand yet.'
const known = new Set(Object.values(RELEASED).flatMap((ids) => ids.split(' ')))

/** The ranking as a tier list, a mode for each role. */
export function calculatedTier(ranked: Ranked[], files: BenchFiles, basis: string): TierList {
  const names = new Map(parseCharacters(files.characters).map((c) => [c.id, c.name]))
  const modes = ROLES.flatMap((role) => {
    const list = ranked.filter((r) => r.role === role && names.has(r.id))
    if (list.length === 0) return []
    const entries = list.map(({ id }, i): TierEntry => {
      const doubt = DOUBTS[id] ?? (known.has(id) ? undefined : UNREAD)
      return {
        characterId: id,
        sourceName: names.get(id)!,
        tier: TIERS.find(([, upTo]) => i < Math.max(1, Math.round(upTo * list.length)))![0],
        ...(doubt && { doubt })
      }
    })
    return [{ mode: role, tiers: TIERS.map(([t]) => t), entries }]
  })
  const total = modes.reduce((n, m) => n + m.entries.length, 0)
  if (total < MIN_ENTRIES)
    throw new Error(`${SOURCE}: ${total} characters calculated, expected at least ${MIN_ENTRIES}`)
  return { source: SOURCE, sourceUrl: SOURCE_URL, experimental: { about: ABOUT, basis }, modes }
}

/** Enough to tell two versions of the files apart. */
function printOf(texts: string[]): string {
  let h = 5381
  for (const t of texts)
    for (let i = 0; i < t.length; i++) h = (Math.imul(h, 33) ^ t.charCodeAt(i)) >>> 0
  return h.toString(36)
}
const today = (): string => new Date().toISOString().slice(0, 10)

/** The files are asked for once a day, and the list is made again only when they changed. */
export async function readCalculatedTier(
  read: (url: string) => Promise<string>,
  saved?: TierList,
  day = today()
): Promise<TierList> {
  const [version, savedDay, print] = saved?.experimental?.basis.split('|') ?? []
  const current = version === String(VERSION) ? saved : undefined
  if (current && savedDay === day) return current
  const texts = await Promise.all(BENCH_FILES.map((n) => read(benchFile(n))))
  const now = printOf(texts)
  const basis = `${VERSION}|${day}|${now}`
  if (current && print === now) return { ...current, experimental: { about: ABOUT, basis } }
  const files = Object.fromEntries(
    BENCH_FILES.map((n, i) => [n, JSON.parse(texts[i]) as unknown])
  ) as unknown as BenchFiles
  const rest = (): Promise<void> => new Promise((done) => setTimeout(done, 0))
  return calculatedTier(await rankHsr(files, rest), files, basis)
}

export const hsrTierCalculated: Provider<TierList> = {
  id: 'hsr.tier.calculated',
  game: 'hsr',
  kind: 'tier',
  label: 'Gacha Hub (experimental)',
  sourceUrl: SOURCE_URL,
  schema: TierListSchema,
  fetch: async (_known, _acceptNote, saved) =>
    readCalculatedTier(
      // together they are 5 MB
      async (url) => (await fetchBuffer(url, { timeoutMs: 60_000, source: true })).toString('utf8'),
      await saved?.()
    )
}
