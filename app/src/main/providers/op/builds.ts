import { BuildIndexSchema } from '../../../shared/schemas'
import { BUILD_SOURCES } from '../../../shared/sources'
import type { Build, BuildField, BuildVariant, Character } from '../../../shared/types'
import { fieldBuild, fieldVariant, NoBuildError } from '../builds/shared'
import type { Provider } from '../types'
import {
  heroName,
  heroNames,
  OUTERPEDIA,
  readOp,
  type Gear,
  type OpData,
  type OpFile
} from './data'
import { plainWords, sentence, statName } from './words'

const SOURCE = BUILD_SOURCES.op.label
export const heroPage = (slug: string): string =>
  `${OUTERPEDIA}/characters/${encodeURIComponent(slug)}`

const NEEDED = [
  ...(['heroes', 'slugs', 'reviews', 'gear', 'presets', 'ranks', 'words'] as const),
  ...(['weapons', 'accessories', 'talismans', 'sets', 'exclusive'] as const)
] satisfies OpFile[]
export type BuildData = { [F in (typeof NEEDED)[number]]: OpData<F> }

/** "ATK>CHC=EFF" with room around the signs; one may be left at the end. */
const order = (stats: string): string =>
  stats
    .replace(/[>=]+$/, '')
    .split(/([>=])/)
    .map((s) => statName(s.trim()))
    .join(' ')

type Names = Record<string, { name: string }>
/** A thing the lists do not have yet would be a number on the page: it is left out. */
const known = (names: Names, id: string): string[] => (names[id] ? [names[id].name] : [])

function gearVariant(gear: Gear, d: BuildData): BuildVariant {
  const pieces = (names: Names, list: Gear['weapons']): string[] =>
    list.flatMap(({ id, mainStat }) =>
      known(names, id).map((n) =>
        mainStat ? `${n} (${mainStat.split('/').map(statName).join(' or ')})` : n
      )
    )
  const substats = gear.substats?.startsWith('$')
    ? d.presets.substats[gear.substats.slice(1)]
    : gear.substats
  return fieldVariant(gear.name, [
    { label: 'Weapon', values: pieces(d.weapons, gear.weapons) },
    { label: 'Accessory', values: pieces(d.accessories, gear.amulets) },
    {
      label: 'Armor sets',
      values: gear.sets.flatMap(({ preset, pieces: own }) => {
        const parts = own ?? d.presets.sets[preset ?? ''] ?? []
        const names = parts.flatMap((p) => known(d.sets, p.set).map((n) => `${n} ×${p.count}`))
        return names.length > 0 && names.length === parts.length ? [names.join(' + ')] : []
      })
    },
    {
      label: 'Talisman',
      values: gear.talismans
        .flatMap((t) => (t.startsWith('$') ? (d.presets.talismans[t.slice(1)] ?? []) : [t]))
        .flatMap((id) => known(d.talismans, id))
    },
    { label: 'Substats', values: substats ? [order(substats)] : [] },
    {
      label: 'Notes',
      values: (gear.note ?? '')
        .split('\n')
        .map((line) => plainWords(line, d.words))
        .filter(Boolean)
    }
  ])
}

const SKILLS = { first: 'First skill', second: 'Second skill', ultimate: 'Ultimate' }

function skillOrder(priority: NonNullable<OpData<'reviews'>[string]['skillPriority']>): string {
  return (Object.keys(SKILLS) as (keyof typeof SKILLS)[])
    .sort((a, b) => priority[a] - priority[b])
    .map((s) => SKILLS[s])
    .join(' > ')
}

export function toOpBuild(d: BuildData, slug: string, html: string): Build {
  const number = d.slugs[slug]
  const hero = d.heroes[number]
  if (!hero) throw new Error(`${SOURCE}: no hero "${slug}" (format changed?)`)
  const review = d.reviews[number]
  const told = (texts: string[] = []): string[] =>
    texts.map((t) => sentence(plainWords(t, d.words))).filter(Boolean)
  const names = heroNames(d.heroes)
  const own = d.ranks.ee[number]
  const fields: BuildField[] = [
    {
      label: 'Skill priority',
      values: review?.skillPriority ? [skillOrder(review.skillPriority)] : []
    },
    {
      label: 'Exclusive Equipment',
      values: known(d.exclusive, number).map(
        (n) => n + (own?.rank && own.rank10 ? `: rank ${own.rank}, ${own.rank10} at +10` : '')
      )
    },
    { label: 'Strengths', values: told(review?.prosCons?.pros) },
    { label: 'Weaknesses', values: told(review?.prosCons?.cons) },
    {
      label: 'Works well with',
      values: (review?.synergies ?? []).flatMap(({ heroes, reason }) => {
        const who = heroes.flatMap((h) => names.get(h) ?? []).join(', ')
        return who ? [`${who}: ${plainWords(reason, d.words)}`] : []
      })
    }
  ]
  const variants = (d.gear[number] ?? []).map((g) => gearVariant(g, d))
  if (variants.length === 0) {
    const sets = hero.recommendedSets.flatMap((id) => known(d.sets, id))
    // nobody wrote a build: what the game itself suggests, next to what is said of the hero
    if (sets.length > 0)
      variants.push(fieldVariant('Suggested by the game', [{ label: 'Armor sets', values: sets }]))
  }
  if (!variants.some((v) => v.fields?.length)) throw new NoBuildError(SOURCE)
  return fieldBuild({
    source: SOURCE,
    characterId: slug,
    url: heroPage(slug),
    html,
    variants,
    fields,
    summary: ''
  })
}

/** `html`: the page of the hero, which says when it was changed. */
export async function opBuild(
  html: string,
  { id }: Character,
  getText: (url: string) => Promise<string>
): Promise<Build> {
  const files = await Promise.all(NEEDED.map(async (f) => [f, await readOp(f, getText)] as const))
  return toOpBuild(Object.fromEntries(files) as unknown as BuildData, id, html)
}

export const opBuildIndex: Provider<Record<string, string>> = {
  id: BUILD_SOURCES.op.index,
  game: 'op',
  kind: 'build',
  label: `${SOURCE} (build index)`,
  sourceUrl: BUILD_SOURCES.op.url,
  schema: BuildIndexSchema,
  fetch: async () => {
    const [heroes, slugs] = await Promise.all([readOp('heroes'), readOp('slugs')])
    return Object.fromEntries(
      Object.entries(slugs).flatMap(([slug, number]) =>
        heroes[number] ? [[heroName(heroes[number]), heroPage(slug)]] : []
      )
    )
  }
}
