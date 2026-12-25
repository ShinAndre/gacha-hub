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
// those of GachaData or, for the identities it does not have yet, of the pages of gacha.gg. All of them use the
// numbers of the game: identity 10216 has the skills 1021601, 1021602...

const ANIMATIONS = 'https://assets.saigo-no-dante.com/'
const WATCH = 'https://saigo-no-dante.com/en/motion/skills/watch'
const TEXTS = 'https://gacha-data.com/limbus-company/skills/'
const GACHADATA = 'https://gacha-data.com'
const GACHAGG = 'https://www.gacha.gg'
/** About 75% of those of December 2026: 919 skills of 200 identities, and 853 texts. */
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

/** GachaData: a table with a line for each skill, whose number is in its picture. */
export function parseSkillTexts(html: string): Map<string, Text> {
  const $ = loadPage(html)
  const heads = $('table.dstable th')
    .toArray()
    .map((h) => clean($(h).text()))
  const [sin, slot, damage, effect] = ['Sin', 'Slot', 'Damage Type', 'Effect'].map((h) =>
    heads.indexOf(h)
  )
  const found = new Map<string, Text>()
  if (Math.min(sin, slot, damage, effect) >= 0)
    for (const row of $('#dsrows tr').toArray()) {
      const cells = $(row).children('td')
      const src = cells.first().find('img').attr('src')
      const id = /\/skills\/(\d+)\.webp$/.exec(src ?? '')?.[1]
      const name = clean(cells.first().find('.nm').text())
      if (!id || !name) continue
      const at = (i: number): string => clean(cells.eq(i).text())
      found.set(id, {
        name,
        type: [at(slot), at(sin), at(damage)].filter(Boolean).join(', '),
        // "[On Use] ... [On Use] ... · Coin 1: [On Hit] ...": a line for each
        text: at(effect)
          .replace(/ · (?=Coin \d)/g, '\n')
          .replace(
            / (?=\[(?:Combat Start|Before Use|On Use|Clash Win|Clash Lose|Attack End)\])/g,
            '\n'
          )
          .replace(/^(Coin \d+:)\n/gm, '$1 '),
        icon: GACHADATA + src!
      })
    }
  if (found.size < MIN_TEXTS)
    throw new Error(`GachaData: ${found.size} texts of skills (layout changed?)`)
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
  label: 'Saigo No Dante and GachaData',
  sourceUrl: 'https://saigo-no-dante.com/en/motion/skills',
  schema: SkillBookSchema,
  fetch: async (_known, _note, saved) => {
    const [index, table, roster] = await Promise.all([
      fetchJson<unknown>(`${ANIMATIONS}index.json`),
      fetchText(TEXTS),
      fetchRosterPages(LC_SLUG)
    ])
    const animations = parseAnimations(index)
    const texts = parseSkillTexts(table)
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
        .filter(([id, a]) => a.identity === number && !texts.has(id))
        .map(([id]) => id)
      const known = missing.flatMap((id) => before.get(watch(number, id)) ?? [])
      if (missing.length > known.length && read < MOST_PAGES) {
        read++
        try {
          const page = await fetchText(`${gachaggUrl(LC_SLUG)}/${encodeURIComponent(c.id)}`)
          for (const [id, text] of parseIdentitySkills(page))
            if (!texts.has(id)) texts.set(id, text)
        } catch (e) {
          // its animations are good without the words
          console.error(`lc.skills: page of ${c.id} not read`, e)
        }
      }
      for (const id of missing) {
        const old = before.get(watch(number, id))
        if (old && !texts.has(id))
          texts.set(id, { name: old.name, type: old.type, text: old.text, icon: old.icon })
      }
      const entry = identityEntry(c, animations, texts)
      if (entry) entries.push(entry)
    }
    return { source: 'Saigo No Dante', entries }
  }
}
