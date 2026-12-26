import { z } from 'zod'
import { getPage } from '../added/pages'
import { requireWholePage } from '../page-date'

// Atlas Academy (atlasacademy.io) publishes the data of the game through a public API; GamePress has what players write.
// Both know a Servant by its number in the game, which is its id here. The data are those of the English server.

export const ATLAS = 'https://api.atlasacademy.io'
export const ATLAS_IMAGES = 'https://static.atlasacademy.io/NA'
export const ATLAS_PAGE = 'https://apps.atlasacademy.io/db/NA/servant'
export const GAMEPRESS = 'https://grandorder.gamepress.gg'
export const SERVANTS = `${ATLAS}/export/NA/basic_servant.json`
export const TIER_LIST = `${GAMEPRESS}/servant-tier-list`

const ServantSchema = z.object({
  id: z.number().int(),
  collectionNo: z.number().int(),
  name: z.string(),
  className: z.string(),
  type: z.string(),
  rarity: z.number().int().min(0).max(5),
  face: z.string(),
  /** by id of its figure; those without a name are the Ascensions */
  costume: z.record(z.string(), z.object({ shortName: z.string() })).optional()
})
export type Servant = z.infer<typeof ServantSchema>
/** The list also has bosses that nobody can summon. */
const isPlayable = (s: Pick<Servant, 'collectionNo' | 'type'>): boolean =>
  s.collectionNo > 0 && (s.type === 'normal' || s.type === 'heroine')

export function parseServants(json: string): Servant[] {
  const read = z.array(ServantSchema).safeParse(JSON.parse(json))
  if (!read.success)
    throw new Error('Atlas Academy: Servants that cannot be read (format changed?)', {
      cause: read.error
    })
  return read.data.filter(isPlayable).sort((a, b) => a.collectionNo - b.collectionNo)
}
export const readServants = async (): Promise<Servant[]> => parseServants(await getPage(SERVANTS))

/** "alterEgo" -> "Alter Ego"; every Beast has a class of its own in the files. */
export const className = (name: string): string =>
  /^(?:beast|uOlgaMarie)/.test(name)
    ? 'Beast'
    : name
        .replace(/([A-Z])/g, ' $1')
        .replace(/^./, (c) => c.toUpperCase())
        .trim()

/** Those whose name and class are not enough to tell them apart, in the words of the players. */
const CALLED: Record<number, string> = {
  78: 'Altria Pendragon (Lancer Alter)',
  220: 'BB (Summer)',
  424: 'Kishinami Hakuno (Male)',
  425: 'Kishinami Hakuno (Female)'
}

/**
 * Names by number. The game gives the same one to more Servants ("Medusa" is a Rider, a Lancer and a Saber): the first keeps
 * it, the others have their class next to it.
 */
export function servantNames(servants: Servant[]): Map<number, string> {
  const names = new Map<number, string>()
  const taken = new Set<string>()
  for (const { collectionNo, name, className: of } of servants) {
    // `"First Hassan"` has quotes of its own
    const plain = CALLED[collectionNo] ?? name.replace(/^"(.*)"$/, '$1')
    const tried = [plain, `${plain} (${className(of)})`, `${plain} (No. ${collectionNo})`]
    const free = tried.find((n) => !taken.has(n)) ?? plain
    taken.add(free)
    names.set(collectionNo, free)
  }
  return names
}

/**
 * GamePress writes the data of a page in one of its scripts: what each part of the page has received, by the name of the
 * part.
 */
export function pageParts(html: string): unknown[] {
  requireWholePage('GamePress', html)
  const start = html.indexOf('window.__remixContext = ')
  const end = html.indexOf(';</script>', start)
  try {
    const context = JSON.parse(html.slice(html.indexOf('{', start), end)) as {
      state: { loaderData: Record<string, unknown> }
    }
    return Object.values(context.state.loaderData)
  } catch (cause) {
    throw new Error('GamePress: no data in the page (layout changed?)', { cause })
  }
}

/** The part of a page that has the form asked for. */
export function readPart<T>(html: string, what: string, schema: z.ZodType<T>): T {
  let failure: z.ZodError | undefined
  for (const part of pageParts(html)) {
    const read = schema.safeParse(part)
    if (read.success) return read.data
    failure = read.error
  }
  throw new Error(`GamePress: no ${what} in the page (format changed?)`, { cause: failure })
}

const NamedSchema = z.object({ name: z.string() }).nullish()
const RankedSchema = z.object({
  slug: z.string(),
  np_target_type: z.string().nullish(),
  np_card_type: NamedSchema,
  /** "284_Altria_Caster_Icon": the number of the Servant is only in the name of its picture */
  icon: z.object({ id: z.string() })
})
const TierSchema = z.object({ docs: z.array(RankedSchema) })
const TierPageSchema = z.object({
  exTier: TierSchema,
  exMinusTier: TierSchema,
  aPlusTier: TierSchema,
  aTier: TierSchema,
  bPlusTier: TierSchema,
  bTier: TierSchema,
  cPlusTier: TierSchema,
  cTier: TierSchema,
  dPlusTier: TierSchema,
  dTier: TierSchema,
  eTier: TierSchema
})
/** From the best to the worst. */
export const TIERS = {
  exTier: 'EX',
  exMinusTier: 'EX-',
  aPlusTier: 'A+',
  aTier: 'A',
  bPlusTier: 'B+',
  bTier: 'B',
  cPlusTier: 'C+',
  cTier: 'C',
  dPlusTier: 'D+',
  dTier: 'D',
  eTier: 'E'
} as const satisfies Record<keyof z.infer<typeof TierPageSchema>, string>

export interface Ranked {
  number: number
  slug: string
  tier: string
  /** the card of its Noble Phantasm: Buster, Arts or Quick */
  card?: string
  /** aoe, st or support: whom the Noble Phantasm hits */
  target?: string
}

export function parseRanked(html: string): Ranked[] {
  const page = readPart(html, 'tier list', TierPageSchema)
  return Object.entries(TIERS).flatMap(([key, tier]) =>
    page[key as keyof typeof TIERS].docs.flatMap((d): Ranked[] => {
      const number = Number(/^0*(\d+)_/.exec(d.icon.id)?.[1])
      if (!number) return []
      return [
        {
          number,
          slug: d.slug,
          tier,
          ...(d.np_card_type ? { card: d.np_card_type.name } : {}),
          ...(d.np_target_type ? { target: d.np_target_type } : {})
        }
      ]
    })
  )
}
export const readRanked = async (): Promise<Ranked[]> => parseRanked(await getPage(TIER_LIST))
