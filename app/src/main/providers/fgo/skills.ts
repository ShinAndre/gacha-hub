import { z } from 'zod'
import { SkillBookSchema } from '../../../shared/schemas'
import type { Skill, SkillBook, SkillEntry } from '../../../shared/skills'
import { fetchBuffer } from '../../http'
import { youtubeSkills } from '../skills-youtube'
import type { Provider } from '../types'
import { ATLAS, ATLAS_PAGE, readServants, servantNames, type Servant } from './data'

/** Every Servant with all it has: 46 MB of text, 3 MB on the way here. */
const FULL = `${ATLAS}/export/NA/nice_servant.json`

const ValuesSchema = z.array(
  z.object({ Rate: z.number().optional(), Value: z.number().optional() })
)
const FunctionSchema = z.object({
  funcType: z.string(),
  funcTargetTeam: z.string(),
  funcPopupText: z.string().default(''),
  buffs: z.array(z.object({ name: z.string(), type: z.string() })).default([]),
  /** by level of the skill, or of the Noble Phantasm */
  svals: ValuesSchema,
  /** the same at 500% of Overcharge */
  svals5: ValuesSchema.optional()
})
type SkillFunction = z.infer<typeof FunctionSchema>
const TextSchema = z
  .string()
  .nullish()
  .transform((t) => t ?? '')
const SkillSchema = z.object({
  num: z.number().default(0),
  name: z.string(),
  detail: TextSchema,
  icon: z.string().nullish(),
  /** the highest is that of the last upgrade */
  priority: z.number().default(0),
  coolDown: z.array(z.number()).default([]),
  functions: z.array(FunctionSchema)
})
const PhantasmSchema = SkillSchema.omit({ coolDown: true }).extend({
  card: z.union([z.string(), z.number()]),
  rank: TextSchema
})
export const FullServantSchema = z.object({
  id: z.number(),
  collectionNo: z.number(),
  type: z.string(),
  skills: z.array(SkillSchema),
  noblePhantasms: z.array(PhantasmSchema),
  classPassive: z.array(SkillSchema),
  appendPassive: z.array(z.object({ num: z.number(), skill: SkillSchema }))
})
export type FullServant = z.infer<typeof FullServantSchema>

/** What a number of the files stands for: "2000" is 20 with one of them and 200 with another. */
const HUNDREDTHS = new Set([
  ...['gainNp', 'lossNp', 'gainNpBuffIndividualSum', 'gainNpIndividualSum', 'gainNpTargetSum'],
  'regainNp'
])
const PLAIN = new Set([
  ...['gainStar', 'lossStar', 'regainStar', 'gainHp', 'lossHp', 'lossHpSafe', 'regainHp'],
  ...['guts', 'reduceHp', 'addMaxhp', 'subMaxhp', 'subSelfdamage', 'addSelfdamage', 'addDamage'],
  ...['shortenSkill', 'delayNpturn', 'upChagetd']
])
const TENTHS = new Set([
  ...['upAtk', 'downAtk', 'upDefence', 'downDefence', 'upCommandall', 'downDefencecommandall'],
  ...['upDefencecommandall', 'upCriticaldamage', 'downCriticaldamage', 'upNpdamage'],
  ...['downNpdamage', 'upDropnp', 'downDropnp', 'upDamagedropnp', 'upCriticalpoint'],
  ...['downCriticalpoint', 'upCriticalrate', 'downCriticalrate', 'downCriticalRateDamageTaken'],
  ...['downCriticalStarDamageTaken', 'upStarweight', 'downStarweight', 'upDamage'],
  ...['upDamageIndividuality', 'upDamageIndividualityActiveonly', 'upCommandatk', 'upTolerance'],
  ...['downTolerance', 'upToleranceSubstate', 'upGrantstate', 'downGrantstate', 'upGainHp'],
  ...['downGainHp', 'upGivegainHp', 'upFuncHpReduce', 'upGrantInstantdeath', 'gutsRatio'],
  ...['upResistInstantdeath', 'upNonresistInstantdeath', 'gainHpPer', 'masterSkillValueUp']
])

const digits = (n: number): string => n.toLocaleString('en-US', { maximumFractionDigits: 1 })
function amount(kind: string, value: number): string | undefined {
  if (HUNDREDTHS.has(kind)) return `${digits(value / 100)}%`
  if (TENTHS.has(kind) || kind.startsWith('damageNp')) return `${digits(value / 10)}%`
  return PLAIN.has(kind) ? digits(value) : undefined
}

/** "ATK Up 10% to 20%", with `scale` telling from what to what; undefined for what has no number. */
function numbersOf(f: SkillFunction): string | undefined {
  // the same skill in the hands of an enemy
  if (f.funcTargetTeam === 'enemy') return undefined
  const kind = f.buffs[0]?.type ?? f.funcType
  const hits = f.funcType.startsWith('damageNp')
  const label = hits
    ? 'Damage'
    : kind.startsWith('gainHp')
      ? 'HP'
      : (f.funcPopupText || (f.buffs[0]?.name ?? '')).replace(/\s+/g, ' ')
  const read = (v: { Value?: number } | undefined): string | undefined =>
    v?.Value ? amount(kind, v.Value) : undefined
  const [first, last, over] = [read(f.svals[0]), read(f.svals.at(-1)), read(f.svals5?.[0])]
  if (!label || label === 'None') return undefined
  // some effects are only of a high Overcharge
  if (!last) return over ? `more ${label} with Overcharge, up to ${over}` : undefined
  const level = first && first !== last ? `${first} to ${last}` : last
  return `${label} ${level}${over && over !== first ? ` (up to ${over} with Overcharge)` : ''}`
}

/** "{{1:Value:m}}" stands for a number of the first effect: tenths with an m, hundredths with a y. */
const filled = (text: string, functions: SkillFunction[]): string =>
  text.replace(/\{\{(\d+):Value:([my])\}\}/g, (_, at: string, unit: string) => {
    const value = functions[Number(at) - 1]?.svals.at(-1)?.Value
    return value === undefined ? '?' : digits(value / (unit === 'm' ? 10 : 100))
  })

const CARDS: Record<string, string> = { 1: 'Arts', 2: 'Buster', 3: 'Quick' }

/** The game marks what an upgrade has made better with a triangle, and writes remarks between angle brackets. */
const plain = (text: string): string =>
  text.replace(/ *▲/g, '').replaceAll('<', '(').replaceAll('>', ')').trim()

const textOf = (s: { detail: string; functions: SkillFunction[] }, scale: string): string => {
  const numbers = [...new Set(s.functions.flatMap((f) => numbersOf(f) ?? []))]
  return [
    plain(filled(s.detail, s.functions)),
    numbers.length > 0 ? `${scale}: ${numbers.join('; ')}.` : ''
  ]
    .filter(Boolean)
    .join('\n')
}

/** The last upgrade of each. */
function newest<T extends { num: number; priority: number }>(list: T[]): T[] {
  const best = new Map<number, T>()
  for (const s of list) {
    const known = best.get(s.num)
    if (!known || s.priority > known.priority) best.set(s.num, s)
  }
  return [...best.values()].sort((a, b) => a.num - b.num)
}

export function toFgoSkills(s: FullServant): Skill[] {
  const skill = (own: FullServant['skills'][number], type: string, scale: string): Skill[] => {
    const [from, to] = [own.coolDown[0], own.coolDown.at(-1)]
    const wait = !from
      ? ''
      : `Cooldown: ${from} turns${to && to !== from ? `, ${to} at the highest level` : ''}.`
    const text = [textOf(own, scale), wait].filter(Boolean).join('\n')
    return text
      ? [{ name: own.name, type, text, ...(own.icon ? { icon: own.icon } : {}), clips: [] }]
      : []
  }
  return [
    ...newest(s.skills).flatMap((k) => skill(k, `Skill ${k.num}`, 'From level 1 to 10')),
    // those with no priority are the same one with another card, or for an enemy
    ...newest(s.noblePhantasms.filter((k) => k.priority > 0)).map((k): Skill => {
      const card = CARDS[k.card]
      return {
        name: [k.name, k.rank].filter(Boolean).join(' '),
        type: `Noble Phantasm${card ? ` (${card})` : ''}`,
        text: textOf(k, 'From NP level 1 to 5'),
        ...(k.icon ? { icon: k.icon } : {}),
        clips: []
      }
    }),
    ...s.appendPassive.flatMap(({ skill: k }, i) =>
      skill({ ...k, coolDown: [] }, `Append Skill ${i + 1}`, 'From level 1 to 10')
    ),
    ...s.classPassive.flatMap((k) => skill({ ...k, coolDown: [] }, 'Class skill', 'It gives'))
  ]
}

const [QUOTE, ESCAPE, OPEN, CLOSE] = ['"', '\\', '{', '}'].map((c) => c.charCodeAt(0))

/**
 * The objects of a list, one at a time: the text of the whole file, and what is made of it, would take hundreds of MB.
 */
export function* objectsOf(file: Uint8Array): Generator<unknown> {
  const decoder = new TextDecoder()
  let depth = 0
  let start = 0
  let quoted = false
  for (let at = 0; at < file.length; at++) {
    const c = file[at]
    if (quoted) {
      if (c === ESCAPE) at++
      else if (c === QUOTE) quoted = false
    } else if (c === QUOTE) quoted = true
    else if (c === OPEN) {
      if (depth++ === 0) start = at
    } else if (c === CLOSE && --depth === 0)
      yield JSON.parse(decoder.decode(file.subarray(start, at + 1)))
  }
  if (depth !== 0) throw new Error('Atlas Academy: the file has no end (cut off?)')
}

const breathe = (): Promise<void> => new Promise((done) => setTimeout(done))

export async function toFgoBook(servants: Servant[], file: Uint8Array): Promise<SkillEntry[]> {
  const names = servantNames(servants)
  const entries: SkillEntry[] = []
  let count = 0
  for (const raw of objectsOf(file)) {
    // the window must not stop while they are read
    if (++count % 10 === 0) await breathe()
    const read = FullServantSchema.safeParse(raw)
    if (!read.success)
      throw new Error('Atlas Academy: skills that cannot be read (format changed?)', {
        cause: read.error
      })
    const { collectionNo: number, type } = read.data
    const name = names.get(number)
    if (!name || (type !== 'normal' && type !== 'heroine')) continue
    entries.push({
      name,
      character: String(number),
      url: `${ATLAS_PAGE}/${number}`,
      skills: toFgoSkills(read.data)
    })
  }
  if (entries.length < servants.length * 0.9 || entries.some((e) => e.skills.length < 4))
    throw new Error('Atlas Academy: Servants without skills (format changed?)')
  return entries
}

const videos = youtubeSkills('fgo')

export const fgoSkills: Provider<SkillBook> = {
  id: 'fgo.skills.atlas',
  game: 'fgo',
  kind: 'skills',
  label: 'Atlas Academy and YouTube',
  sourceUrl: ATLAS_PAGE,
  schema: SkillBookSchema,
  fetch: async (known, note, saved) => {
    const [servants, file, shown] = await Promise.all([
      readServants(),
      fetchBuffer(FULL, { timeoutMs: 120_000, source: true }),
      videos.fetch(known, note, saved)
    ])
    return {
      source: 'Atlas Academy',
      entries: [...(await toFgoBook(servants, file)), ...shown.entries]
    }
  }
}
