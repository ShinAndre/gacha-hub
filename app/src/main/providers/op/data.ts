import { z } from 'zod'
import { getPage } from '../added/pages'

// Outerpedia is open source (github.com/Sevih/outerpedia, MIT) and keeps its data in files: those taken from the game and
// those written by its people. They are read in place of its pages.

export const OUTERPEDIA = 'https://outerpedia.com'
export const OP_IMAGES = 'https://img.outerpedia.com/images/characters'
const DATA = 'https://raw.githubusercontent.com/Sevih/outerpedia/HEAD/data'

/** A text of the game, in all its languages. */
export const TextSchema = z.object({ en: z.string() }).transform((t) => t.en)
const NamedSchema = z.record(z.string(), z.object({ name: TextSchema }))

const HeroSchema = z.object({
  name: TextSchema,
  nickname: TextSchema,
  showNickName: z.boolean().optional(),
  rarity: z.number().int().min(1).max(3),
  element: z.string(),
  class: z.string(),
  tags: z.array(z.string()).default([]),
  skills: z.array(z.string()),
  recommendedSets: z.array(z.string()).default([])
})
export type Hero = z.infer<typeof HeroSchema>

const TextsSchema = z.array(TextSchema).default([])
const ReviewSchema = z.object({
  rank: z.string().optional(),
  rankPvp: z.string().optional(),
  role: z.string().optional(),
  skillPriority: z
    .object({ first: z.number(), second: z.number(), ultimate: z.number() })
    .optional(),
  prosCons: z.object({ pros: TextsSchema, cons: TextsSchema }).optional(),
  synergies: z.array(z.object({ heroes: z.array(z.string()), reason: TextSchema })).default([]),
  videos: z
    .array(
      z.object({ platform: z.string(), id: z.string(), author: z.string().nullable().optional() })
    )
    .default([])
})
export type Review = z.infer<typeof ReviewSchema>

const PieceSchema = z.object({ id: z.string(), mainStat: z.string().optional() })
const SetPiecesSchema = z.array(z.object({ set: z.string(), count: z.number() }))
const GearSchema = z.object({
  name: z.string(),
  weapons: z.array(PieceSchema).default([]),
  amulets: z.array(PieceSchema).default([]),
  /** ids, or "$" and the name of a preset */
  talismans: z.array(z.string()).default([]),
  sets: z
    .array(z.object({ preset: z.string().optional(), pieces: SetPiecesSchema.optional() }))
    .default([]),
  substats: z.string().optional(),
  note: TextSchema.optional()
})
export type Gear = z.infer<typeof GearSchema>

const EffectNamesSchema = z.object({
  effects: NamedSchema,
  effectByKey: z.object({
    buff: z.record(z.string(), z.string()),
    debuff: z.record(z.string(), z.string())
  })
})
export type EffectNames = z.infer<typeof EffectNamesSchema>

/** Each file with what is read of it. */
const FILES = {
  heroes: ['generated/characters', z.record(z.string(), HeroSchema)],
  /** address of the page of a hero -> its number */
  slugs: ['generated/characters-slug-to-id', z.record(z.string(), z.string())],
  reviews: ['curated/characters', z.record(z.string(), ReviewSchema)],
  gear: ['curated/gear-reco', z.record(z.string(), z.array(GearSchema))],
  presets: [
    'curated/gear-presets',
    z.object({
      talismans: z.record(z.string(), z.array(z.string())),
      sets: z.record(z.string(), SetPiecesSchema),
      substats: z.record(z.string(), z.string())
    })
  ],
  ranks: [
    'curated/equipment',
    z.object({
      ee: z.record(z.string(), z.object({ rank: z.string(), rank10: z.string() }).partial())
    })
  ],
  weapons: ['generated/equipment/weapon', NamedSchema],
  accessories: ['generated/equipment/accessory', NamedSchema],
  talismans: ['generated/equipment/talisman', NamedSchema],
  sets: ['generated/equipment/sets', NamedSchema],
  exclusive: ['generated/equipment/ee', NamedSchema],
  words: ['generated/glossaries', EffectNamesSchema]
} as const
export type OpFile = keyof typeof FILES
export type OpData<F extends OpFile> = z.infer<(typeof FILES)[F][1]>

export const opAddress = (file: string): string => `${DATA}/${file}.json`

/** Reads one of the files. Each is asked for once in a few minutes, as more sources share them. */
export async function readOp<F extends OpFile>(
  file: F,
  getText?: (url: string) => Promise<string>
): Promise<OpData<F>> {
  const [path, schema] = FILES[file]
  const text = await getPage(opAddress(path), getText)
  const read = schema.safeParse(JSON.parse(text))
  if (!read.success)
    throw new Error(`Outerpedia: ${path} cannot be read (format changed?)`, { cause: read.error })
  return read.data as OpData<F>
}

/**
 * Name of a hero, the one that tells it from its other versions: "Demiurge Stella" and "Stella" are both just "Stella"
 * in the files.
 */
export function heroName({ name, nickname, showNickName, tags }: Hero): string {
  if (tags.includes('core-fusion')) return `Core Fusion ${name}`
  return showNickName ? `${nickname} ${name}` : name
}

/** Names by number, for the texts that speak of other heroes. */
export const heroNames = (heroes: OpData<'heroes'>): Map<string, string> =>
  new Map(Object.entries(heroes).map(([number, hero]) => [number, heroName(hero)]))
