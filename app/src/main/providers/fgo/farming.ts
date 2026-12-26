import { z } from 'zod'
import type { FarmingGuide, GuidePage, GuideSection } from '../../../shared/guides'
import { normalizeName } from '../../../shared/names'
import { FarmingGuideSchema } from '../../../shared/schemas'
import { fetchText, isNetworkError } from '../../http'
import { spaced } from '../added'
import { readGuide } from '../farming'
import type { Provider } from '../types'
import { ATLAS, ATLAS_IMAGES, GAMEPRESS, readPart } from './data'

const GACHAGG = 'https://www.gacha.gg/fate-grand-order/'
const ITEMS = `${ATLAS}/export/NA/nice_item.json`
const MATERIALS = `${GAMEPRESS}/c/materials`

const ItemsSchema = z.array(
  z.object({
    id: z.number(),
    name: z.string(),
    type: z.string(),
    background: z.string(),
    uses: z.array(z.string()).default([])
  })
)
const COLOURS = { bronze: 'Bronze', silver: 'Silver', gold: 'Gold' } as const
type Colour = keyof typeof COLOURS
const isColour = (c: string): c is Colour => c in COLOURS

export interface Material {
  name: string
  colour: Colour
}
/** What Servants are raised with, but for what the daily quests give: gems, pieces and monuments of each class. */
export function parseMaterials(json: string): Material[] {
  return ItemsSchema.parse(JSON.parse(json)).flatMap(({ name, type, background, uses }) =>
    type === 'skillLvUp' &&
    uses.includes('ascension') &&
    isColour(background) &&
    !/^(?:Magic |Secret )?Gem of |(?: Piece| Monument)$/.test(name)
      ? [{ name, colour: background }]
      : []
  )
}

const ListSchema = z.object({
  list: z.object({
    listData: z.object({
      docs: z.array(z.object({ id: z.string(), slug: z.string().nullish(), name: z.string() }))
    })
  })
})
const PageSchema = z.object({
  entry: z.object({
    data: z.object({
      Material: z.object({
        name: z.string(),
        best_drop_locations: z
          .array(
            z.object({
              ap_per_drop: z.number().nullish(),
              quest_dropped_from: z
                .object({
                  name: z.string(),
                  main_quest_chapter: z.object({ name: z.string() }).nullish(),
                  main_quest: z.object({ name: z.string() }).nullish()
                })
                .nullish()
            })
          )
          .nullish()
      })
    })
  })
})

/** The best quests of a material, the cheapest first. */
const BEST = 3
export function bestQuests(html: string): string[][] {
  const { Material } = readPart(html, 'material', PageSchema).entry.data
  return (Material.best_drop_locations ?? [])
    .flatMap(({ ap_per_drop: ap, quest_dropped_from: quest }) => {
      if (!ap || !quest) return []
      const [chapter = '', area = ''] = [quest.main_quest_chapter?.name, quest.main_quest?.name]
      // some areas are written with their chapter
      const place = area.startsWith(chapter) ? area : [chapter, area].filter(Boolean).join(', ')
      return [{ ap, name: quest.name, place }]
    })
    .sort((a, b) => a.ap - b.ap)
    .slice(0, BEST)
    .map((q) => [q.name, q.place, String(q.ap)])
}

/** About sixty pages, whose numbers change with a new chapter of the story: they are read again after a week. */
const WEEK = 7 * 24 * 60 * 60_000
const MATERIALS_TITLE = 'Where to farm each material'

export async function readMaterials(
  getText: (url: string) => Promise<string>,
  now = Date.now()
): Promise<GuidePage> {
  const [items, list] = await Promise.all([getText(ITEMS), getText(MATERIALS)])
  const slugs = new Map(
    readPart(list, 'materials', ListSchema).list.listData.docs.map((d) => [
      normalizeName(d.name),
      d.slug ?? d.id
    ])
  )
  const rows: Record<Colour, string[][]> = { bronze: [], silver: [], gold: [] }
  for (const { name, colour } of parseMaterials(items)) {
    const slug = slugs.get(normalizeName(name))
    if (!slug) continue
    try {
      const quests = bestQuests(await getText(`${MATERIALS}/${encodeURIComponent(slug)}`))
      rows[colour].push(...quests.map((q, i) => [i === 0 ? name : '', ...q]))
    } catch (e) {
      if (isNetworkError(e)) throw e
      console.error(`GamePress: ${name} not read`, e)
    }
  }
  const sections = Object.entries(COLOURS).flatMap(([colour, title]): GuideSection[] =>
    rows[colour as Colour].length > 0
      ? [
          {
            title: `${title} materials`,
            level: 2,
            tables: [
              { head: ['Material', 'Quest', 'Where', 'AP for each'], rows: rows[colour as Colour] }
            ]
          }
        ]
      : []
  )
  if (sections.length === 0) throw new Error('GamePress: no material with its quests')
  return {
    title: MATERIALS_TITLE,
    topic: 'resources',
    url: MATERIALS,
    source: 'GamePress',
    readAt: new Date(now).toISOString(),
    sections
  }
}

export const fgoFarming: Provider<FarmingGuide> = {
  id: 'fgo.farming',
  game: 'fgo',
  kind: 'farming',
  label: 'gacha.gg and GamePress (guides)',
  sourceUrl: `${GACHAGG}progression`,
  schema: FarmingGuideSchema,
  fetch: async (_known, _note, saved) => {
    const fromGachagg = readGuide(
      { name: 'gacha.gg', base: GACHAGG, root: 'main article' },
      [
        ['How to start', 'premium', 'reroll'],
        ['Banners now and next', 'premium', 'banners', `${ATLAS_IMAGES}/Items/6.png`],
        ['Levels, QP and bond', 'resources', 'progression', `${ATLAS_IMAGES}/Items/5.png`],
        ['How battles work', 'routine', 'mechanics']
      ],
      async (url) => spaced(await fetchText(url))
    )
    const fromGamepress = readGuide(
      // the comments of the readers are in the outer box only
      { name: 'GamePress', base: `${GAMEPRESS}/p/`, root: 'main main' },
      [['Bond points', 'routine', 'bond-points-and-bond-experience']],
      fetchText
    )
    const materials = async (): Promise<GuidePage[]> => {
      const before = (await saved?.())?.pages.find((p) => p.title === MATERIALS_TITLE)
      if (before?.readAt && Date.now() - Date.parse(before.readAt) < WEEK) return [before]
      try {
        return [await readMaterials(fetchText)]
      } catch (e) {
        console.error('fgo.farming: materials not read', e)
        return before ? [before] : []
      }
    }
    const [general, bond, farm] = await Promise.all([
      fromGachagg,
      fromGamepress.catch((e: unknown) => {
        console.error('fgo.farming: GamePress not read', e)
        return undefined
      }),
      materials()
    ])
    return {
      source: 'gacha.gg and GamePress',
      pages: [
        ...farm,
        ...general.pages.map((p) => ({ ...p, source: 'gacha.gg' })),
        ...(bond?.pages ?? []).map((p) => ({ ...p, source: 'GamePress' }))
      ]
    }
  }
}
