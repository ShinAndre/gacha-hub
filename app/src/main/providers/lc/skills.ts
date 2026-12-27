import { z } from 'zod'
import { SkillBookSchema } from '../../../shared/schemas'
import type { Skill, SkillBook, SkillClip, SkillEntry } from '../../../shared/skills'
import type { Character } from '../../../shared/types'
import { fetchJson, fetchText } from '../../http'
import { fetchRosterPages, gachaggUrl } from '../gachagg'
import { loadPage } from '../load-page'
import { clean } from '../tier-label'
import type { Provider } from '../types'
import { identityNumber, LC_SLUG, parseLcCharacters } from './characters'

// saigo-no-dante.com, a fan site, has an animation of every skill, but its words are in Korean. Names and texts in English are
// those of the game itself (Limbus-Localization-Files) or, for the identities it does not have yet, of the pages of
// gacha.gg. The files do not tell sin and kind of damage: limbus-calculator does, by name. All of them use the numbers
// of the game: identity 10216 has the skills 1021601, 1021602...

const ANIMATIONS = 'https://assets.saigo-no-dante.com/'
const WATCH = 'https://saigo-no-dante.com/en/motion/skills/watch'
const TEXTS = 'https://raw.githubusercontent.com/x1bViolet/Limbus-Localization-Files/HEAD/'
const DATA =
  'https://raw.githubusercontent.com/pixelenjoyer57-droid/limbus-calculator/HEAD/public/gamedata/identities.json'
const SKILL_FILES = [
  'Skills',
  ...Array.from({ length: 12 }, (_, i) => `Skills_personality-${String(i + 1).padStart(2, '0')}`)
]
const NAME_FILES = ['BattleKeywords', 'SkillTag']
/** Names of effects that came with a chapter or an event; without one of them its name stays as the game writes it. */
const MORE_NAMES =
  'a1c7p1,a1c7p3,a1c8p3,a1c9p1,a1c9p2,a1c9p3,a1c9116,a1c10p3,tkt,tkt-re,walpu4,walpu6'
    .split(',')
    .map((n) => `BattleKeywords-${n}`)
const GACHAGG = 'https://www.gacha.gg'
/** About 75% of those of December 2026: 919 skills of 200 identities, and 921 texts. */
const MIN_ANIMATED = 690
const MIN_TEXTS = 640
/** Pages of identities read in one update. */
const MOST_PAGES = 30

const IndexSchema = z.array(
  z.object({
    slug: z.string(),
    identityId: z.string().optional(),
    skillId: z.number().optional(),
    state: z.string().optional(),
    layers: z.number().optional(),
    meta: z.string()
  })
)

/** The states of a skill that say something without knowing its mechanics, with their names. */
const STATES: Record<string, string> = { 'v:base': 'Usual', 'v:best': 'At its strongest' }

interface Animated {
  identity: string
  clips: SkillClip[]
}

/** Animations by the number of the skill. A skill without its usual state keeps the first one there is. */
export function parseAnimations(json: unknown): Map<string, Animated> {
  const found = new Map<string, Animated & { other?: SkillClip }>()
  for (const { slug, identityId, skillId, state = '', layers, meta } of IndexSchema.parse(json)) {
    // the E.G.O have others, and none of the skills has a picture in layers so far
    if (!slug.startsWith('id') || !identityId || !skillId || layers) continue
    if (!/^[\w./-]+\/layers\.json$/.test(meta) || meta.includes('..')) continue
    const id = String(skillId)
    const skill = found.get(id) ?? { identity: identityId, clips: [] }
    found.set(id, skill)
    const clip = { url: ANIMATIONS + meta }
    const note = STATES[state]
    if (!note) skill.other ??= clip
    else if (state === 'v:base') skill.clips.unshift({ ...clip, note })
    else skill.clips.push({ ...clip, note })
  }
  if (found.size < MIN_ANIMATED)
    throw new Error(`saigo-no-dante.com: ${found.size} animated skills (format changed?)`)
  return new Map(
    [...found].map(([id, { identity, clips, other }]) => [
      id,
      { identity, clips: clips.length ? clips : other ? [other] : [] }
    ])
  )
}

type Text = Omit<Skill, 'clips'>

const ListSchema = z.object({ dataList: z.array(z.unknown()).nullish() })
const SkillSchema = z.object({
  id: z.number(),
  levelList: z
    .array(
      z.object({
        name: z.string().nullish(),
        desc: z.string().nullish(),
        coinlist: z
          .array(
            z.object({ coindescs: z.array(z.object({ desc: z.string().nullish() })).nullish() })
          )
          .nullish()
      })
    )
    .nonempty()
})
const NameSchema = z.object({ id: z.string(), name: z.string() })
const DataSchema = z.array(
  z.object({
    sinner: z.string().optional(),
    name: z.string(),
    skills: z.array(z.unknown()),
    defense: z.array(z.unknown()).optional()
  })
)
const MoveSchema = z.object({
  name: z.string(),
  kind: z.string(),
  slot: z.string().optional(),
  // what is left out is the usual one
  sin: z.string().nullable().default('WRATH'),
  dmgType: z.string().default('SLASH')
})

/** The Sinners in the order of their numbers. */
const SINNERS =
  'Yi Sang,Faust,Don Quixote,Ryōshū,Meursault,Hong Lu,Heathcliff,Ishmael,Rodion,Sinclair,Outis,Gregor'.split(
    ','
  )
/** Colours of the sins, as gacha.gg names the pictures of the skills. */
const COLOURS: Record<string, string> = {
  WRATH: 'crimson',
  LUST: 'scarlet',
  SLOTH: 'amber',
  GLUTTONY: 'shamrock',
  GLOOM: 'azure',
  PRIDE: 'indigo',
  ENVY: 'violet'
}
const each = <T>(file: unknown, schema: z.ZodType<T>): T[] =>
  (ListSchema.parse(file).dataList ?? []).flatMap((x) => schema.safeParse(x).data ?? [])
const letters = (name: string): string =>
  name
    .replace(/<[^>]*>/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, '')
const word = (s: string | null): string => (s ? s[0].toUpperCase() + s.slice(1).toLowerCase() : '')

/** The English texts of the game: the skills of the identities, and the names of the effects they tell in brackets. */
export function parseSkillTexts(
  skills: unknown[],
  names: unknown[],
  data: unknown
): Map<string, Text> {
  const said = new Map(names.flatMap((f) => each(f, NameSchema)).map((n) => [n.id, n.name]))
  const moves = new Map<string, (z.infer<typeof MoveSchema> & { of: string })[]>()
  for (const who of DataSchema.parse(data))
    for (const x of [...who.skills, ...(who.defense ?? [])]) {
      const move = MoveSchema.safeParse(x).data
      if (!move) continue
      const key = letters(move.name)
      moves.set(key, [
        ...(moves.get(key) ?? []),
        { ...move, of: `${who.name} ${who.sinner ?? ''}` }
      ])
    }
  const plain = (s?: string | null): string =>
    (s ?? '')
      .replace(/<\/?(?:style|color|u|s|link|noparse|size|sprite)\b[^>]*>/g, '')
      .replace(/\[([^[\]]+)\]/g, (all, id: string) => said.get(id) ?? all)
  const found = new Map<string, Text>()
  for (const { id, levelList } of skills.flatMap((f) => each(f, SkillSchema))) {
    const number = String(id)
    const sinner = SINNERS[Number(number.slice(1, 3)) - 1]
    const top = levelList.at(-1)!
    const name = clean(plain(top.name))
    if (!/^1\d{6}$/.test(number) || !sinner || !name) continue
    const same = moves.get(letters(name)) ?? []
    const move =
      same.find((m) => m.of.includes(sinner)) ?? (same.length === 1 ? same[0] : undefined)
    const colour = COLOURS[move?.sin ?? '']
    const coins = (top.coinlist ?? []).flatMap((c, i) => {
      const text = (c.coindescs ?? []).map((d) => clean(plain(d.desc))).filter(Boolean)
      return text.length > 0 ? [`Coin ${i + 1}: ${text.join(' ')}`] : []
    })
    found.set(number, {
      name,
      type: move
        ? [
            /^S\d/.test(move.slot ?? '') ? `Skill ${move.slot!.slice(1)}` : word(move.kind),
            word(move.sin),
            /^(guard|evade)$/.test(move.kind) ? '' : word(move.dmgType)
          ]
            .filter(Boolean)
            .join(', ')
        : '',
      text: [...plain(top.desc).split('\n').map(clean), ...coins].filter(Boolean).join('\n'),
      ...(colour && { icon: `${GACHAGG}/img/${LC_SLUG}/dm/skill/f/${number}_${colour}.webp` })
    })
  }
  if (found.size < MIN_TEXTS)
    throw new Error(`Limbus-Localization-Files: ${found.size} texts of skills (format changed?)`)
  return found
}

/** gacha.gg: a card for each skill at each Uptie, the last one with everything. */
export function parseIdentitySkills(html: string): Map<string, Text> {
  const $ = loadPage(html)
  const found = new Map<string, Text>()
  for (const card of $('article').toArray()) {
    const src = $(card).find('img').first().attr('src')
    const id = /\/skill\/f\/(\d+)_\w+\.webp$/.exec(src ?? '')?.[1]
    const title = $(card).find('h3').first()
    // one is written "<size=120%>C</size>ONTROLLING..."
    const name = clean(title.text().replace(/<\/?size[^>]*>/g, ''))
    if (!id || !name) continue
    const slot = title.prev('p').clone()
    slot.find('span').remove()
    const marks = title
      .next()
      .find('img[title]')
      .toArray()
      .map((i) => clean($(i).attr('title')))
    const effects = $(card).children('div').last()
    const lines = effects
      .children('p')
      .toArray()
      .flatMap((p) => $(p).text().split('\n'))
    const coins = effects
      .find('ol > li')
      .toArray()
      .map((li) => {
        const [coin, text] = $(li).children('span').toArray()
        return `Coin ${clean($(coin).text())}: ${clean($(text).text())}`
      })
    found.set(id, {
      name,
      type: [clean(slot.text()), ...marks].filter(Boolean).join(', '),
      text: [...lines.map(clean), ...coins].filter(Boolean).join('\n'),
      icon: GACHAGG + src!
    })
  }
  return found
}

const watch = (identity: string, skill: string): string =>
  `${WATCH}?skill=${encodeURIComponent(`id${identity}~${skill}`)}`

/** Skills of an identity, in the order of their numbers: with an animation, a text or both. */
export function identityEntry(
  character: Character,
  animations: Map<string, Animated>,
  texts: Map<string, Text>
): SkillEntry | null {
  const number = identityNumber(character)
  if (!number) return null
  const ids = [
    ...new Set([
      ...[...animations].filter(([, a]) => a.identity === number).map(([id]) => id),
      ...[...texts.keys()].filter((id) => id.length === 7 && id.startsWith(number))
    ])
  ].sort()
  if (ids.length === 0) return null
  return {
    name: character.name,
    character: character.id,
    url: watch(number, ids.find((id) => animations.has(id)) ?? ids[0]),
    skills: ids.map((id) => ({
      ...(texts.get(id) ?? { name: `Skill ${Number(id.slice(5))}`, type: '', text: '' }),
      clips: animations.get(id)?.clips ?? [],
      ...(animations.has(id) ? { url: watch(number, id) } : {})
    }))
  }
}

export const lcSkills: Provider<SkillBook> = {
  id: 'lc.skills.saigo',
  game: 'lc',
  kind: 'skills',
  label: 'Saigo No Dante and the texts of the game',
  sourceUrl: 'https://saigo-no-dante.com/en/motion/skills',
  schema: SkillBookSchema,
  fetch: async (_known, _note, saved) => {
    const file = (name: string): Promise<unknown> => fetchJson<unknown>(`${TEXTS}${name}.json`)
    const [index, skills, names, more, data, roster] = await Promise.all([
      fetchJson<unknown>(`${ANIMATIONS}index.json`),
      Promise.all(SKILL_FILES.map(file)),
      Promise.all(NAME_FILES.map(file)),
      Promise.all(MORE_NAMES.map((n) => file(n).catch(() => ({})))),
      fetchJson<unknown>(DATA),
      fetchRosterPages(LC_SLUG)
    ])
    const animations = parseAnimations(index)
    const texts = parseSkillTexts(skills, [...more, ...names], data)
    const characters = parseLcCharacters(roster)
    // what was read from gacha.gg the last time, by the address of the skill
    const before = new Map(
      ((await saved?.())?.entries ?? []).flatMap((e) =>
        e.skills.flatMap((s) => (s.url && s.type ? [[s.url, s] as const] : []))
      )
    )
    let read = 0
    const entries: SkillEntry[] = []
    for (const c of characters) {
      const number = identityNumber(c)!
      const missing = [...animations]
        .filter(([id, a]) => a.identity === number && !texts.get(id)?.type)
        .map(([id]) => id)
      const known = missing.flatMap((id) => before.get(watch(number, id)) ?? [])
      if (missing.length > known.length && read < MOST_PAGES) {
        read++
        try {
          const page = await fetchText(`${gachaggUrl(LC_SLUG)}/${encodeURIComponent(c.id)}`)
          for (const [id, text] of parseIdentitySkills(page))
            if (!texts.get(id)?.type) texts.set(id, text)
        } catch (e) {
          // its animations are good without the words
          console.error(`lc.skills: page of ${c.id} not read`, e)
        }
      }
      for (const id of missing) {
        const old = before.get(watch(number, id))
        if (old && !texts.get(id)?.type)
          texts.set(id, { name: old.name, type: old.type, text: old.text, icon: old.icon })
      }
      const entry = identityEntry(c, animations, texts)
      if (entry) entries.push(entry)
    }
    return { source: 'Saigo No Dante', entries }
  }
}
