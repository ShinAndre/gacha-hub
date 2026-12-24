import { load } from 'cheerio'
import { SkillBookSchema } from '../../shared/schemas'
import type { Skill, SkillBook, SkillEntry } from '../../shared/skills'
import { fetchText } from '../http'
import type { Provider } from './types'

// The official wiki of HoYoverse has text, icon and animation of the skills. Its pages can be read freely; the list of
// them cannot, so new characters are looked for among the pages that follow the last one known: the wiki numbers its
// pages one after the other, whatever they are about.

type WikiGame = 'hsr' | 'zzz'

/** `menu`: id of the characters in the wiki; `known`: their pages in December 2026, and the last page of any kind. */
const WIKI: Record<WikiGame, { menu: string; known: number[]; last: number }> = {
  hsr: {
    menu: '104',
    known: [
      6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29,
      710, 711, 712, 789, 791, 801, 804, 1226, 1228, 1387, 1389, 1392, 1533, 1535, 1537, 1638, 1639,
      1640, 1806, 1807, 1808, 1919, 1920, 1924, 2366, 2367, 2494, 2495, 2511, 2642, 2643, 2657,
      2947, 2948, 2949, 3057, 3150, 3151, 3285, 3286, 3287, 3322, 3324, 3560, 3561, 3688, 3691,
      3767, 3768, 3769, 3885, 3886, 3956, 3957, 4003, 4060, 4736, 4737, 4781, 4997, 5005, 5006,
      5217, 5335, 5338, 5339, 6565, 6566, 10192, 10393, 10630, 10631, 11114, 11115, 11116
    ],
    last: 11116
  },
  zzz: {
    menu: '8',
    known: [
      2, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 89, 125, 126, 350, 368, 369, 381, 382,
      529, 530, 537, 538, 588, 589, 618, 619, 620, 626, 707, 750, 751, 752, 837, 838, 901, 902, 907,
      908, 909, 932, 934, 960, 961, 995, 998, 1038, 1039, 1072, 1073, 1082, 1084, 1085, 1112, 1113,
      1185, 1186, 1201, 1202, 1227, 1228, 1229
    ],
    last: 1229
  }
}

const HOUR = 3_600_000
/** A page read less than this ago is not asked for again. */
const READ_FRESH = 20 * HOUR
/** Pages missing in a row that mean the end. */
const END = 25
/** New pages looked at in one update, so that the first one does not last forever. */
const MOST_NEW = 400
/** Pages still missing that are asked for again: a page may be published after those that follow it. */
const MOST_ABSENT = 60
/** Failures after which an update leaves the other pages as they were. */
const MOST_FAILURES = 3
/** Characters that may lose their skills in one update before the new pages are not believed. */
const MOST_LOST = 3

/** Buttons drawn in the texts of Zenless Zone Zero. */
const BUTTONS: Record<string, string> = {
  icon_normal: 'Basic Attack',
  icon_switch: 'Switch Character',
  icon_special: 'Special Attack',
  icon_special_ready: 'EX Special Attack',
  icon_evade: 'Dodge',
  icon_ultimate: 'Ultimate',
  icon_joy: 'Movement Stick'
}

/** The paragraphs of a piece of HTML, without empty ones. */
function linesOf(html: string): string[] {
  const $ = load(html, null, false)
  $('custom-icon').each((_, e) => {
    $(e).replaceWith(`[${BUTTONS[$(e).attr('iconid') ?? ''] ?? 'Button'}]`)
  })
  $('br').replaceWith('\n')
  $('p, li, div, h1, h2, h3, h4, tr').append('\n')
  return (
    $.root()
      .text()
      .split('\n')
      // the texts of the memosprites begin with a bar
      .map((l) =>
        l
          .replace(/\s+/g, ' ')
          .trim()
          .replace(/^\|\s*/, '')
      )
      .filter(Boolean)
  )
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)
const text = (v: unknown): string => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '')
const isHttps = (v: unknown): v is string => typeof v === 'string' && /^https:\/\/\S+$/.test(v)

/** The animations of a skill. The single one is left over from before the list, when there is a list. */
function clipsOf(single: unknown, list: unknown): Skill['clips'] {
  const clips: Skill['clips'] = []
  const add = (url: unknown, note = ''): void => {
    if (!isHttps(url) || !/\.gif$/i.test(url) || clips.some((c) => c.url === url)) return
    clips.push({ url, ...(note ? { note } : {}) })
  }
  for (const c of Array.isArray(list) ? list : []) if (isRecord(c)) add(c.url, text(c.description))
  if (!clips.length) add(single)
  return clips
}

const icon = (v: unknown): { icon?: string } => (isHttps(v) ? { icon: v } : {})

/** First line of the text of a Star Rail skill. The other traces are bonuses and have none. */
const HSR_TYPE = /^(?:Basic (?:ATK|Attack)|(?:\w+ )?Skill|Ultimate|(?:\w+ )?Talent|Technique)$/i
const HSR_ORDER = ['Basic ATK', 'Skill', 'Ultimate', 'Talent', 'Technique']

function hsrSkills(data: Record<string, unknown>): Skill[] {
  const points = isRecord(data.points) ? data.points : {}
  // the version of the skills after a character was improved; what it leaves out is as before
  const newer = data.isEnhanced === true && isRecord(data.pointsEnhanced) ? data.pointsEnhanced : {}
  const isSkill = (p: unknown): boolean =>
    isRecord(p) && HSR_TYPE.test(linesOf(String(p.desc ?? ''))[0] ?? '')
  const improved = Object.values(newer).some(isSkill)
  const skills = Object.entries(improved ? newer : points).flatMap(([key, p]): Skill[] => {
    if (!isRecord(p)) return []
    const before = isRecord(points[key]) ? points[key] : {}
    const own = clipsOf(p.img, p.trace_imgs)
    const clips = own.length || !improved ? own : clipsOf(before.img, before.trace_imgs)
    const [first = '', ...rest] = linesOf(String(p.desc ?? ''))
    const typed = HSR_TYPE.test(first)
    const name = text(p.title)
    // a skill of an unusual kind says it nowhere, but has its animation
    if (!name || (!typed && !clips.length)) return []
    const type = typed ? first.replace(/^Basic Attack$/i, 'Basic ATK') : ''
    // the name is sometimes repeated under the type
    const lines = (typed ? rest : [first, ...rest]).filter((l) => l !== name)
    return [{ name, type, text: lines.join('\n'), ...icon(p.icon), clips }]
  })
  const place = (s: Skill): number => (HSR_ORDER.indexOf(s.type) + 1 || HSR_ORDER.length + 1) - 1
  return skills.sort((a, b) => place(a) - place(b))
}

function zzzSkills(data: Record<string, unknown>): Skill[] {
  return (Array.isArray(data.list) ? data.list : []).flatMap((group): Skill[] => {
    if (!isRecord(group) || !Array.isArray(group.children)) return []
    return group.children.flatMap((c): Skill[] => {
      if (!isRecord(c)) return []
      const title = text(c.title)
      const lines = linesOf(String(c.desc ?? ''))
      const clips = clipsOf(c.img, c.talent_imgs)
      if (!title || (!lines.length && !clips.length)) return []
      // "Dash Attack: Jack in the Box"
      const [, type, name] = /^([^:]+):\s*(.+)$/.exec(title) ?? [null, text(group.title), title]
      return [{ name, type, text: lines.join('\n'), ...icon(c.icon_url || group.icon_url), clips }]
    })
  })
}

const PART: Record<WikiGame, [id: string, read: (data: Record<string, unknown>) => Skill[]]> = {
  hsr: ['trace', hsrSkills],
  zzz: ['agent_talent', zzzSkills]
}

export interface WikiPage {
  name: string
  menu: string
  skills: Skill[]
}

/** A page of the wiki; null when there is none with that number. */
export function parseWikiPage(answer: string, game: WikiGame): WikiPage | null {
  const { retcode, data } = JSON.parse(answer) as { retcode?: unknown; data?: unknown }
  if (retcode === 404) return null
  const page = isRecord(data) ? data.page : undefined
  if (retcode !== 0 || !isRecord(page) || !Array.isArray(page.modules))
    throw new Error(`HoYoWiki: page not understood (code ${String(retcode)})`)
  const [part, read] = PART[game]
  const menu = String(page.menu_id ?? '')
  const skills =
    menu === WIKI[game].menu
      ? page.modules
          .flatMap((m) => (isRecord(m) && Array.isArray(m.components) ? m.components : []))
          .filter((c) => isRecord(c) && c.component_id === part && typeof c.data === 'string')
          .flatMap((c) => {
            const parsed: unknown = JSON.parse((c as { data: string }).data || 'null')
            return isRecord(parsed) ? read(parsed) : []
          })
      : []
  return { name: text(page.name), menu, skills }
}

const pageOf = (game: WikiGame, id: number): string =>
  `https://wiki.hoyolab.com/pc/${game}/entry/${id}`

export async function readWiki(
  game: WikiGame,
  saved: SkillBook | undefined,
  getPage: (id: number) => Promise<string>,
  now: Date = new Date()
): Promise<SkillBook> {
  const { menu, known, last: lastKnown } = WIKI[game]
  const entries = new Map<number, SkillEntry>(
    (saved?.entries ?? []).map((e) => [Number(e.url.split('/').at(-1)), e])
  )
  const failures: unknown[] = []
  let lost = 0
  /** False when there is no such page, null when it could not be read. */
  const read = async (id: number): Promise<boolean | null> => {
    try {
      const page = parseWikiPage(await getPage(id), game)
      if (!page) return false
      if (page.menu !== menu || !page.name) return true
      const before = entries.get(id)
      if (before?.skills.length && !page.skills.length) {
        lost++
        return true
      }
      entries.set(id, {
        name: page.name,
        url: pageOf(game, id),
        skills: page.skills,
        readAt: now.toISOString()
      })
      return true
    } catch (e) {
      failures.push(e)
      return null
    }
  }
  const givenUp = (): boolean => failures.length >= MOST_FAILURES

  for (const id of new Set([...known, ...entries.keys()])) {
    if (givenUp()) break
    const age = now.getTime() - Date.parse(entries.get(id)?.readAt ?? '')
    if (!(age >= 0 && age < READ_FRESH)) await read(id)
  }
  if (lost > MOST_LOST)
    throw new Error(`HoYoWiki: ${lost} characters without skills (layout changed?)`)

  let last = Math.max(lastKnown, saved?.pages?.last ?? 0)
  const absent = new Set<number>()
  for (const id of saved?.pages?.absent ?? [])
    if (givenUp() || (await read(id)) !== true) absent.add(id)
  const start = last
  let missing: number[] = []
  for (let id = start + 1; missing.length < END && id <= start + MOST_NEW && !givenUp(); id++) {
    const there = await read(id)
    if (there === null) break
    if (!there) missing.push(id)
    else {
      last = id
      missing.forEach((m) => absent.add(m))
      missing = []
    }
  }

  const list = [...entries.values()]
  if (!list.some((e) => e.skills.length))
    throw failures[0] ?? new Error('HoYoWiki: no skill in its pages (layout changed?)')
  if (failures.length) console.error(`${game}: some pages of HoYoWiki not read`, failures[0])
  return {
    source: 'HoYoWiki',
    entries: list,
    pages: { last, absent: [...absent].sort((a, b) => a - b).slice(-MOST_ABSENT) }
  }
}

export function hoyowikiSkills(game: WikiGame): Provider<SkillBook> {
  const api = `https://sg-wiki-api-static.hoyolab.com/hoyowiki/${game}/wapi/entry_page`
  const headers = { 'x-rpc-language': 'en-us', 'x-rpc-wiki_app': game }
  return {
    id: `${game}.skills.hoyowiki`,
    game,
    kind: 'skills',
    label: 'HoYoWiki',
    sourceUrl: `https://wiki.hoyolab.com/pc/${game}/home`,
    schema: SkillBookSchema,
    fetch: async (_known, _note, saved) =>
      readWiki(game, await saved?.(), (id) => fetchText(`${api}?entry_page_id=${id}`, { headers }))
  }
}
