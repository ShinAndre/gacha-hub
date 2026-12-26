import { z } from 'zod'
import { BuildIndexSchema } from '../../../shared/schemas'
import { BUILD_SOURCES } from '../../../shared/sources'
import type { Build, Character } from '../../../shared/types'
import { fieldBuild, fieldVariant, NoBuildError, shorten } from '../builds/shared'
import { loadPage } from '../load-page'
import { clean } from '../tier-label'
import type { Provider } from '../types'
import { GAMEPRESS, readPart, readRanked, readServants, servantNames } from './data'

const SOURCE = BUILD_SOURCES.fgo.label
export const servantPage = (slug: string): string =>
  `${GAMEPRESS}/c/servants/${encodeURIComponent(slug)}`

const TextSchema = z.string().nullish()
const RatingSchema = z.number().nullish()
const NameSchema = z.object({ name: z.string() })
const PageSchema = z.object({
  servant: z.object({
    library_id: z.number(),
    damage_rating: RatingSchema,
    critical_rating: RatingSchema,
    support_rating: RatingSchema,
    durability_rating: RatingSchema,
    utility_rating: RatingSchema,
    np_gain_rating: RatingSchema,
    summon_availability: NameSchema.nullish(),
    recommended_ces: z.array(NameSchema.nullable()).nullish(),
    writeup_overview: TextSchema,
    writeup_tier_list_explanation: TextSchema,
    writeup_strengths: TextSchema,
    writeup_weaknesses: TextSchema,
    writeup_gameplay_tips: TextSchema,
    writeup_recommended_ces: TextSchema,
    writeup_skill_level_recommendation: z
      .array(
        z.object({
          level_up_skill: NameSchema.nullish(),
          level_up_importance: NameSchema.nullish()
        })
      )
      .nullish()
  })
})
type ServantPage = z.infer<typeof PageSchema>['servant']

const TOP = 5
const RATINGS = {
  damage_rating: 'Damage',
  critical_rating: 'Critical',
  np_gain_rating: 'NP gain',
  support_rating: 'Support',
  durability_rating: 'Durability',
  utility_rating: 'Utility'
} as const satisfies Partial<Record<keyof ServantPage, string>>

const wordsOf = (html: string | null | undefined): string => {
  if (!html) return ''
  const $ = loadPage(html)
  $('p, li, h2, h3, h4, br').after(' ')
  return clean($('body').text())
}

const POINT_MAX = 260
/** An article in a line for each of its headings: "Low Damage: his overall damage output is on the low side." */
export function pointsOf(html: string | null | undefined): string[] {
  if (!html) return []
  const $ = loadPage(html)
  const heads = $('h2, h3, h4').toArray()
  if (heads.length === 0) {
    const text = wordsOf(html)
    return text ? [shorten(text, POINT_MAX)] : []
  }
  return heads.flatMap((h) => {
    const title = clean($(h).text())
    const next = $(h).nextUntil('h2, h3, h4')
    next.find('li').after(' ')
    const text = clean(
      next
        .map((_, e) => `${$(e).text()} `)
        .get()
        .join('')
    )
    if (!title) return []
    return [text ? `${title}: ${shorten(text, POINT_MAX)}` : title]
  })
}

/** The words of the page about the importance of a skill, the first ones first. */
const IMPORTANCE = ['Highest', 'Higher', 'High', 'Medium', 'Low', 'Lower', 'Lowest']
const rank = (word: string): number => {
  const at = IMPORTANCE.indexOf(word)
  return at < 0 ? IMPORTANCE.length : at
}

export function toFgoBuild(html: string, characterId: string, url: string): Build {
  const { servant } = readPart(html, 'Servant', PageSchema)
  if (String(servant.library_id) !== characterId)
    throw new Error(
      `${SOURCE}: the page is about Servant ${servant.library_id}, not ${characterId}`
    )
  const skills = (servant.writeup_skill_level_recommendation ?? [])
    .flatMap(({ level_up_skill: skill, level_up_importance: importance }) =>
      skill && importance ? [{ name: skill.name, importance: importance.name }] : []
    )
    .sort((a, b) => rank(a.importance) - rank(b.importance))
  const essences = [...new Set((servant.recommended_ces ?? []).flatMap((ce) => ce?.name ?? []))]
  const said = wordsOf(servant.writeup_recommended_ces)
  const ratings = Object.entries(RATINGS).flatMap(([key, label]) => {
    const value = servant[key as keyof typeof RATINGS]
    return value ? [`${label}: ${value} of ${TOP}`] : []
  })
  const summary =
    wordsOf(servant.writeup_tier_list_explanation) || wordsOf(servant.writeup_overview)
  const points = pointsOf(servant.writeup_strengths)
  // the newest ones have their numbers before anybody writes about them
  if (!essences.length && !skills.length && !points.length && !summary)
    throw new NoBuildError(SOURCE)
  return fieldBuild({
    source: SOURCE,
    characterId,
    url,
    html,
    variants: [
      fieldVariant('How to build', [
        { label: 'Craft Essences', values: essences },
        { label: 'Which ones to choose', values: said ? [shorten(said)] : [] },
        {
          label: 'Skills to raise first',
          values: skills.map((s) => `${s.name} (${s.importance.toLowerCase()} priority)`)
        }
      ])
    ].concat(
      // nothing to equip, yet something to say
      essences.length || skills.length || said ? [] : [fieldVariant('About', [])]
    ),
    fields: [
      { label: 'Strengths', values: points },
      { label: 'Weaknesses', values: pointsOf(servant.writeup_weaknesses) },
      { label: 'Tips', values: pointsOf(servant.writeup_gameplay_tips) },
      { label: 'Ratings', values: ratings },
      {
        label: 'How to get',
        values: servant.summon_availability ? [servant.summon_availability.name] : []
      }
    ],
    summary
  })
}

export const fgoBuild = (html: string, { id }: Character, url: string): Build =>
  toFgoBuild(html, id, url)

export const fgoBuildIndex: Provider<Record<string, string>> = {
  id: BUILD_SOURCES.fgo.index,
  game: 'fgo',
  kind: 'build',
  label: `${SOURCE} (build index)`,
  sourceUrl: BUILD_SOURCES.fgo.url,
  schema: BuildIndexSchema,
  fetch: async () => {
    const [servants, ranked] = await Promise.all([readServants(), readRanked()])
    const names = servantNames(servants)
    return Object.fromEntries(
      ranked.flatMap(({ number, slug }) => {
        const name = names.get(number)
        return name ? [[name, servantPage(slug)]] : []
      })
    )
  }
}
