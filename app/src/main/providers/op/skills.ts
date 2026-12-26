import { z } from 'zod'
import { SkillBookSchema } from '../../../shared/schemas'
import type { Skill, SkillBook, SkillEntry } from '../../../shared/skills'
import { fetchBuffer } from '../../http'
import { youtubeSkills } from '../skills-youtube'
import type { Provider } from '../types'
import { heroPage } from './builds'
import { heroName, OP_IMAGES, opAddress, readOp, type OpData } from './data'
import { sentence } from './words'

const TextOrNoneSchema = z
  .object({ en: z.string().nullable().optional() })
  .nullish()
  .transform((t) => t?.en ?? '')
const LevelSchema = z.object({
  desc: TextOrNoneSchema,
  cool: z.number().optional(),
  vars: z.record(z.string(), z.record(z.string(), z.string())).default({})
})
export const OpSkillsSchema = z.record(
  z.string(),
  z.object({
    name: TextOrNoneSchema,
    type: z.string(),
    desc: TextOrNoneSchema,
    icon: z.string().nullish(),
    requireAP: z.number().nullish(),
    burstAP: z.array(z.number()).nullish(),
    levels: z.array(LevelSchema)
  })
)
export type OpSkills = z.infer<typeof OpSkillsSchema>

/** The skills with words of their own; the others are the parts of a chain, and what every hero of a class has. */
const KINDS: Record<string, string> = {
  first: 'First skill',
  second: 'Second skill',
  ultimate: 'Ultimate',
  chain_passive: 'Chain Passive',
  fusion_passive: 'Core Fusion',
  extra: 'Extra skill'
}
const BURSTS = ['burst_1', 'burst_2', 'burst_3']

/** "[Buff_V_2000012_1_1]" stands for a number of the level: its chance, its value or its turns. */
function textOf(text: string, vars: OpSkills[string]['levels'][number]['vars']): string {
  return text
    .replace(/<\/?color[^>]*>/g, '')
    .replace(/\[Buff_([CVT])_(\w+)\]/g, (_, what: string, key: string) => {
      const value = vars[key]?.[what.toLowerCase()]
      return value ?? '?'
    })
    .replace(/\\n/g, '\n')
    .split('\n')
    .map((line) => sentence(line.trim()))
    .filter(Boolean)
    .join('\n')
}

/** The skills of a hero at their highest level, with the three bursts under the one they belong to. */
export function toOpSkills(ids: string[], all: OpSkills): Skill[] {
  const own = ids.flatMap((id) => all[id] ?? [])
  const bursts = BURSTS.flatMap((type) => own.find((s) => s.type === type) ?? [])
  return Object.keys(KINDS).flatMap((type) =>
    own
      .filter((s) => s.type === type)
      .flatMap((s): Skill[] => {
        const top = s.levels.at(-1)
        const name = s.name.replace(/\\n/g, ' ')
        const lines = [textOf(top?.desc || s.desc, top?.vars ?? {})]
        if (top?.cool) lines.push(`Cooldown: ${top.cool} turns.`)
        // the points of the bursts are written on the skill they make stronger
        if (s.burstAP?.length)
          lines.push(
            ...bursts.map((b, i) => {
              const last = b.levels.at(-1)
              const what = textOf(last?.desc || b.desc || b.name, last?.vars ?? {})
              return `Burst ${i + 1} (${s.burstAP![i]} AP): ${what.replace(/\n/g, '; ')}`
            })
          )
        const text = lines.filter(Boolean).join('\n')
        if (!name || !text) return []
        return [
          {
            name,
            type: KINDS[type],
            text,
            ...(s.icon ? { icon: `${OP_IMAGES}/${iconFolder(s.icon)}/${s.icon}.webp` } : {}),
            clips: []
          }
        ]
      })
  )
}
const iconFolder = (icon: string): string => (icon.startsWith('Skill_Chain') ? 'chain' : 'skills')

/** The channel of the game, as Outerpedia writes it. */
const OFFICIAL = '아우터플레인 공식 채널'

export function toOpBook(
  heroes: OpData<'heroes'>,
  slugs: OpData<'slugs'>,
  reviews: OpData<'reviews'>,
  skills: OpSkills
): SkillEntry[] {
  return Object.entries(slugs).flatMap(([slug, number]): SkillEntry[] => {
    const hero = heroes[number]
    if (!hero) return []
    const videos = (reviews[number]?.videos ?? [])
      .filter((v) => v.platform === 'youtube' && v.author === OFFICIAL)
      .map((v) => ({ id: v.id, by: 'OUTERPLANE', official: true }))
    return [
      {
        name: heroName(hero),
        character: slug,
        url: heroPage(slug),
        skills: toOpSkills(hero.skills, skills),
        ...(videos.length > 0 ? { videos } : {})
      }
    ]
  })
}

const videos = youtubeSkills('op')

/** 8 MB of text, more than a page may be. */
const readSkills = async (): Promise<OpSkills> => {
  const file = await fetchBuffer(opAddress('generated/skills'), { timeoutMs: 60_000, source: true })
  const read = OpSkillsSchema.safeParse(JSON.parse(file.toString('utf8')))
  if (!read.success)
    throw new Error('Outerpedia: skills that cannot be read (format changed?)', {
      cause: read.error
    })
  return read.data
}

export const opSkills: Provider<SkillBook> = {
  id: 'op.skills.outerpedia',
  game: 'op',
  kind: 'skills',
  label: 'Outerpedia and YouTube',
  sourceUrl: 'https://outerpedia.com/characters',
  schema: SkillBookSchema,
  fetch: async (known, note, saved) => {
    const [heroes, slugs, reviews, skills, shown] = await Promise.all([
      readOp('heroes'),
      readOp('slugs'),
      readOp('reviews'),
      readSkills(),
      videos.fetch(known, note, saved)
    ])
    const entries = toOpBook(heroes, slugs, reviews, skills)
    if (entries.filter((e) => e.skills.length >= 4).length < entries.length / 2)
      throw new Error('Outerpedia: heroes without skills (format changed?)')
    return { source: 'Outerpedia', entries: [...entries, ...shown.entries] }
  }
}
