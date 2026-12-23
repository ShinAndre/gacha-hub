import type * as cheerio from 'cheerio'
import type { AnyNode, Element } from 'domhandler'
import { BuildIndexSchema } from '../../../shared/schemas'
import { fetchText } from '../../http'
import type { Build, BuildVariant } from '../../../shared/types'
import type { Provider } from '../types'
import { readPageDate, requireWholePage } from '../page-date'
import { BUILD_INDEX_URL } from '../../../shared/sources'
import { loadPage } from '../load-page'

export const GAME8_BUILDS_INDEX_URL = BUILD_INDEX_URL.hsr as string
const BASE = 'https://game8.co'
const SUMMARY_MAX = 500

const clean = (s: string): string => s.replace(/\s+/g, ' ').trim()

/**
 * Game8 "All Best Builds" index -> { source name: absolute character page url }.
 * First cell of each row of the "Character | Build" table links to the character page.
 * Returns {} when the table is missing (the provider turns that into an error).
 */
export function parseGame8BuildIndex(html: string): Record<string, string> {
  const $ = loadPage(html)
  const out: Record<string, string> = {}
  $('table').each((_, table) => {
    if (clean($(table).find('tr').first().text()) !== 'Character Build') return
    $(table)
      .find('tr')
      .each((__, row) => {
        const a = $(row).children('td').first().find('a.a-link').first()
        const href = a.attr('href')
        const name =
          clean(a.text()) ||
          clean((a.find('img').attr('alt') ?? '').replace(/^Star Rail\s*-\s*/i, ''))
        if (!href || !name || Object.hasOwn(out, name)) return
        out[name] = href.startsWith('/') ? `${BASE}${href}` : href
      })
  })
  return out
}

// Game8 labels the relic slots "Sphere"/"Rope"; normalised to the in-game names "Planar Sphere"/"Link Rope".
const STAT_LABELS: Record<string, string> = { Sphere: 'Planar Sphere', Rope: 'Link Rope' }

const itemNames = ($: cheerio.CheerioAPI, cell: cheerio.Cheerio<Element>): string[] =>
  cell
    .find('a.a-link')
    .map((_, a) => clean($(a).text()))
    .get()
    .filter(Boolean)

const lines = (cell: cheerio.Cheerio<Element>): string[] => {
  const c = cell.clone()
  c.find('br').replaceWith('\n')
  return c.text().split('\n').map(clean).filter(Boolean)
}

/** Walk the siblings of the first h2 whose text matches until the next h2. */
function section($: cheerio.CheerioAPI, h2: RegExp): AnyNode[] {
  const start = $('h2')
    .filter((_, h) => h2.test(clean($(h).text())))
    .first()
  if (!start.length) return []
  return start.nextUntil('h2').toArray()
}

const stars = (s: string): number => (s.match(/★/g) ?? []).length

function parseSkillPriority($: cheerio.CheerioAPI): string | null {
  const rows: { name: string; n: number }[] = []
  const trace = $('h3')
    .filter((_, h) => /^Combat Traces$/i.test(clean($(h).text())))
    .first()
  trace
    .nextUntil('h2, h3')
    .filter('table')
    .first()
    .find('tr')
    .each((_, tr) => {
      const name = clean($(tr).children('td').first().text())
      const n = stars($(tr).children('td').eq(1).text())
      if (name && n) rows.push({ name, n })
    })
  if (!rows.length) return null
  rows.sort((a, b) => b.n - a.n) // stable: page order within equal stars
  return rows
    .map((r, i) => (i === 0 ? r.name : `${rows[i - 1].n === r.n ? ' = ' : ' > '}${r.name}`))
    .join('')
}

/**
 * Game8 character page -> Build. Never throws: missing sections give empty fields.
 * One variant per build on the page ("DoT Support", "DoT DPS", ...), named after its heading;
 * the top-level weapons/sets/planars/mainStats/subStats mirror variants[0].
 */
export function parseGame8Build(html: string, characterId: string, url: string): Build {
  const $ = loadPage(html)
  const variants: BuildVariant[] = []

  const prefix = clean(
    $('h2')
      .filter((_, h) => /Best Builds$/i.test(clean($(h).text())))
      .first()
      .text()
  )
    .replace(/Best Builds$/i, '')
    .replace(/(?:'|\u2019)s\s*$/i, '')
    .trim()
  const builds = section($, /Best Builds$/i)
  let heading = ''
  for (const node of builds) {
    const el = $(node)
    if (el.is('h3')) heading = clean(el.text())
    if (!(
      el.is('table') &&
      el.find('th').filter((_, th) => /^Best Light Cone$/i.test(clean($(th).text()))).length
    ))
      continue
    let name = heading.replace(/\s*Build$/i, '')
    if (prefix && name.startsWith(prefix)) name = name.slice(prefix.length).trim()
    const v: BuildVariant = {
      name: name || `Build ${variants.length + 1}`,
      weapons: [],
      sets: [],
      planars: [],
      mainStats: {},
      subStats: []
    }
    const add = (list: string[], n: string): void => {
      if (!list.includes(n)) list.push(n)
    }
    const rows = el.find('tr').toArray()
    for (let i = 0; i < rows.length; i++) {
      const head = clean($(rows[i]).children('th').first().text())
      const cells = $(rows[i + 1] ?? []).children('td')
      if (!cells.length) continue
      if (/^Best Light Cone$/i.test(head)) {
        cells.each((_, td) => itemNames($, $(td)).forEach((n) => add(v.weapons, n)))
      } else if (/^Best Relic$/i.test(head)) {
        itemNames($, cells.eq(0)).forEach((n) => add(v.sets, n))
        cells
          .eq(1)
          .find('.align')
          .each((_, d) => {
            const label = clean($(d).find('b').first().text()).replace(/:$/, '')
            const value = clean($(d).clone().find('b').remove().end().text())
            if (label && value) v.mainStats[STAT_LABELS[label] ?? label] = value
          })
      } else if (/^Best Ornament$/i.test(head)) {
        itemNames($, cells.eq(0)).forEach((n) => add(v.planars, n))
        v.subStats = lines(cells.eq(1))
      }
    }
    variants.push(v)
  }
  const top: BuildVariant = variants[0] ?? {
    name: '',
    weapons: [],
    sets: [],
    planars: [],
    mainStats: {},
    subStats: []
  }

  // Summary: the paragraphs between the first build table and the next heading.
  let summary = ''
  const first = builds.findIndex(
    (n) => $(n).is('table') && $(n).find('th').text().includes('Best Light Cone')
  )
  if (first >= 0) {
    const parts: string[] = []
    for (const n of builds.slice(first + 1)) {
      if ($(n).is('h3, h4, table')) break
      if ($(n).is('p')) parts.push(clean($(n).text()))
    }
    summary = parts.filter(Boolean).join(' ')
    if (summary.length > SUMMARY_MAX)
      summary = `${summary.slice(0, SUMMARY_MAX).replace(/\s+\S*$/, '')}…`
  }

  const teams: Build['teams'] = []
  let current = ''
  let taken = false
  for (const node of section($, /Best Teams$/i)) {
    const el = $(node)
    if (el.is('h3')) {
      current = clean(el.text())
      taken = false
    } else if (el.is('table') && current && !taken) {
      taken = true
      const row = el.find('tr').eq(1)
      const members = row
        .children('th, td')
        .map((_, c) => clean($(c).text()))
        .get()
        .filter(Boolean)
      if (members.length) teams.push({ name: current, members })
    }
  }

  const out: Build = {
    characterId,
    source: 'Game8',
    sourceUrl: url,
    weapons: top.weapons,
    sets: top.sets,
    planars: top.planars,
    mainStats: top.mainStats,
    subStats: top.subStats,
    variants,
    skillPriority: parseSkillPriority($),
    teams,
    summary
  }
  const sourceUpdated = readPageDate(html)
  if (sourceUpdated) out.sourceUpdated = sourceUpdated
  return out
}

/** About 75% of the 93 pages of December 2026. */
const MIN_PAGES = 70

/** Throws when the index has lost many pages, so that the saved one is kept. */
export function requireBuildIndex(index: Record<string, string>): Record<string, string> {
  const n = Object.keys(index).length
  if (n < MIN_PAGES)
    throw new Error(
      `Game8: ${n} build pages in the index, expected at least ${MIN_PAGES} (layout changed?)`
    )
  return index
}

export const hsrBuildIndexGame8: Provider<Record<string, string>> = {
  id: 'hsr.buildindex.game8',
  game: 'hsr',
  kind: 'build',
  label: 'Game8 (build index)',
  sourceUrl: GAME8_BUILDS_INDEX_URL,
  schema: BuildIndexSchema,
  fetch: async () => {
    const html = await fetchText(GAME8_BUILDS_INDEX_URL)
    requireWholePage('Game8', html)
    return requireBuildIndex(parseGame8BuildIndex(html))
  }
}
