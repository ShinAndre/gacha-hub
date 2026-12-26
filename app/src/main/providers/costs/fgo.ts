import { z } from 'zod'
import { addUp, type CostItem, type CostPart, type Costs } from '../../../shared/costs'

const MaterialsSchema = z.record(
  z.string(),
  z.object({
    items: z.array(
      z.object({ item: z.object({ name: z.string(), icon: z.string() }), amount: z.number() })
    ),
    qp: z.number()
  })
)
const CostsSchema = z.object({
  collectionNo: z.number(),
  lvMax: z.number(),
  /** EXP to reach each level, from the first one */
  expGrowth: z.array(z.number()),
  ascensionMaterials: MaterialsSchema,
  skillMaterials: MaterialsSchema,
  appendSkillMaterials: MaterialsSchema,
  appendPassive: z.array(
    z.object({
      unlockMaterials: z.array(
        z.object({ item: z.object({ name: z.string(), icon: z.string() }), amount: z.number() })
      )
    })
  ),
  coin: z.object({ summonNum: z.number() }).nullish()
})

export const fgoCostsPage = (id: string): string =>
  `https://api.atlasacademy.io/nice/NA/servant/${id}`

const ICONS = 'https://static.atlasacademy.io/NA'
/** The 4-star card of any class, the one the daily quests give most of. */
const CARD = {
  name: 'Blaze of Wisdom (4★, any class)',
  exp: 27_000,
  icon: `${ICONS}/Faces/f_97704000.png`
}
const SKILLS = 3

function itemsOf(steps: z.infer<typeof MaterialsSchema>, times = 1): CostItem[] {
  const all = Object.values(steps)
  const qp = all.reduce((sum, s) => sum + s.qp, 0)
  return addUp([
    [{ name: 'QP', count: qp * times, icon: `${ICONS}/Items/5.png` }],
    ...all.map((s) =>
      s.items.map(({ item, amount }) => ({
        name: item.name,
        count: amount * times,
        icon: item.icon
      }))
    )
  ])
}

export function parseFgoCosts(json: string, id: string): Pick<Costs, 'goal' | 'parts' | 'notes'> {
  const read = CostsSchema.safeParse(JSON.parse(json))
  if (!read.success)
    throw new Error('Atlas Academy: costs that cannot be read (format changed?)', {
      cause: read.error
    })
  const s = read.data
  if (String(s.collectionNo) !== id)
    throw new Error(`Atlas Academy: Servant ${s.collectionNo} in place of ${id}`)
  const exp = s.expGrowth[s.lvMax - 1]
  if (!exp) throw new Error('Atlas Academy: a Servant without EXP (format changed?)')
  const appends = s.appendPassive.length
  const coins = s.appendPassive.flatMap((a) => a.unlockMaterials)
  const ascends = Object.keys(s.ascensionMaterials).length > 0
  const parts: CostPart[] = [
    {
      name: `Levels, up to ${s.lvMax}`,
      items: [{ name: CARD.name, count: Math.ceil(exp / CARD.exp), icon: CARD.icon }]
    },
    ...(ascends ? [{ name: 'The four Ascensions', items: itemsOf(s.ascensionMaterials) }] : []),
    { name: 'The three skills, up to level 10', items: itemsOf(s.skillMaterials, SKILLS) },
    ...(appends > 0
      ? [
          {
            name: `The ${appends} Append Skills, up to level 10`,
            items: itemsOf(s.appendSkillMaterials, appends)
          },
          {
            name: 'Opening the Append Skills',
            items: addUp(
              coins.map(({ item, amount }) => [{ name: item.name, count: amount, icon: item.icon }])
            ),
            copies: true as const
          }
        ]
      : [])
  ]
  return {
    goal: `level ${s.lvMax}, with every Ascension and every skill at level 10`,
    parts,
    notes: [
      'Cards of the same class as the Servant give a fifth more EXP. The QP to use the cards depend on the level of the Servant, and are not counted.',
      ...(ascends ? [] : ['Its Ascensions come from the story, without spending anything.']),
      ...(s.coin && appends > 0
        ? [
            `Servant Coins come from summoning the same Servant again (${s.coin.summonNum} each time) and from its bond levels.`
          ]
        : []),
      'Append Skills can wait: most Servants need only their three skills. Levels above the last one take Holy Grails, and are not counted.'
    ]
  }
}
