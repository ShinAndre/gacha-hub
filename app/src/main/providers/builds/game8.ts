import type * as cheerio from 'cheerio'
import type { AnyNode, Element } from 'domhandler'
import type { Build, BuildField, BuildVariant } from '../../../shared/types'
import { loadPage } from '../load-page'
import {
  cellsOf,
  clean,
  fieldBuild,
  fieldVariant,
  game8Url,
  lines,
  NoBuildError,
  paragraphs,
  section
} from './shared'

const SOURCE = 'Game8'

/** Names of the items a cell links to; a picture alone gives its text. */
function links($: cheerio.CheerioAPI, cell: cheerio.Cheerio<AnyNode>): string[] {
  const c = cell.clone()
  c.find('template').remove()
  const names = c
    .find('a')
    .toArray()
    .map((a) => clean($(a).text()) || pictureName($, a))
    .filter(Boolean)
  return [...new Set(names)]
}

const pictureName = ($: cheerio.CheerioAPI, e: AnyNode): string =>
  clean($(e).find('img').first().attr('alt') ?? '')
    .replace(/^.* - /, '')
    .replace(/ Icon$/, '')
    .replace(/^Endfield /, '')

/** The character in a cell of a team: the text of its link, or the words before its rarity. */
function memberIn($: cheerio.CheerioAPI, cell: cheerio.Cheerio<AnyNode>): string {
  const name = (e: cheerio.Cheerio<AnyNode>): string =>
    clean(e.text()).replace(/\s*Rarity: ?\d.*$/, '')
  const link = cell.find('a').first()
  if (link.length) return name(link) || pictureName($, link[0])
  return pictureName($, cell[0]) || name(cell)
}

/** What follows the title of the builds. Only the page of a character with its release still to come may lack it. */
function buildSection(
  $: cheerio.CheerioAPI,
  level: 2 | 3,
  title: RegExp
): { nodes: AnyNode[]; character: string } {
  const heading = $(`h${level}`)
    .toArray()
    .map((h) => clean($(h).text()))
    .find((t) => title.test(t))
  if (heading === undefined) {
    const upcoming = $('h2').filter((_, h) => /\bRelease Date$/i.test(clean($(h).text())))
    if (upcoming.length > 0) throw new NoBuildError(SOURCE)
    throw new Error(`${SOURCE}: no title of the builds on the page (layout changed?)`)
  }
  return {
    nodes: section($, level, title),
    character: heading
      .replace(title, '')
      .replace(/['’]s$/, '')
      .trim()
  }
}

const headOf = ($: cheerio.CheerioAPI, table: AnyNode): string =>
  clean($(table).find('tr').first().text())

const isTable = (e: AnyNode): e is Element => 'name' in e && e.name === 'table'

interface FoundTable {
  /** the h3 above it */
  title: string
  /** name of its tab, when it is in one */
  tab: string
  table: Element
}

/** Tables of a section, also those in tabs. */
function tables($: cheerio.CheerioAPI, nodes: AnyNode[]): FoundTable[] {
  let title = ''
  return nodes.flatMap((n) => {
    if ($(n).is('h3')) title = clean($(n).text())
    if (isTable(n)) return [{ title, tab: '', table: n }]
    if (!$(n).is('.a-tabContainer')) return []
    const names = $(n)
      .find('.a-tab')
      .toArray()
      .map((t) => clean($(t).text()))
    return $(n)
      .find('.a-tabPanel')
      .toArray()
      .flatMap((panel, i) =>
        $(panel)
          .find('table')
          .toArray()
          .map((table) => ({ title, tab: names[i] ?? '', table }))
      )
  })
}

/** Name of a build: its heading without the character and the word "Build". */
function variantName(title: string, character: string, nth: number): string {
  let name = title.replace(/:.*$/, '').replace(/ Builds?\b/i, '')
  if (name.startsWith(character)) name = name.slice(character.length).replace(/^['’]s\b/, '')
  return clean(name) || `Build ${nth}`
}

/** Rows "skill | ★★★ or 1st" as "A = B > C", highest first. */
function priority(rows: { name: string; rank: number }[]): string[] {
  const sorted = rows.filter((r) => r.name && r.rank > 0).sort((a, b) => b.rank - a.rank)
  if (sorted.length === 0) return []
  return [
    sorted
      .map((r, i) =>
        i === 0 ? r.name : `${sorted[i - 1].rank === r.rank ? ' = ' : ' > '}${r.name}`
      )
      .join('')
  ]
}

const stars = (s: string): number => (s.match(/★/g) ?? []).length

/**
 * The layout Game8 gave its newest pages in December 2026: each title of the table is a row of its own, with what it
 * is about in the rows below. The other W-Engines are in a table further down.
 */
function newerZzzTable(
  $: cheerio.CheerioAPI,
  table: Element,
  nodes: AnyNode[]
): { fields: BuildField[]; skills: string[] } {
  const under = new Map<string, Element[]>()
  let title = ''
  $(table)
    .find('tr')
    .each((_, row) => {
      const head = $(row).children('th')
      if (head.length) title = clean(head.text()).toLowerCase()
      else under.set(title, [...(under.get(title) ?? []), row])
    })
  const engines = links($, $(under.get('w-engine') ?? []))
  const others = tables($, nodes)
    .filter((t) => /^W-Engine ?Description/i.test(headOf($, t.table)))
    .flatMap((t) => $(t.table).find('tr').toArray())
    .flatMap((r) => links($, $(r).children('td').first()))
  const [sets, ...stats] = under.get('drive discs') ?? []
  const discs = $(sets)
    .children('td')
    .toArray()
    .flatMap((td) => {
      const pieces = /^\d-pc/.exec(clean($(td).text()))?.[0]
      return links($, $(td)).map((n) => (pieces ? `${n} (${pieces})` : n))
    })
  const statFields = stats
    .flatMap((r) => lines($, $(r).children('td')))
    .flatMap((l): BuildField[] => {
      const [, label, value] = /^(Slot \d|Substats): ?(.+)$/i.exec(l) ?? []
      return label ? [{ label: label.replace(/^Slot/i, 'Disc'), values: [value] }] : []
    })
  return {
    fields: [
      { label: 'W-Engine', values: engines },
      { label: 'Alternatives', values: others.filter((n) => !engines.includes(n)) },
      { label: 'Drive Discs', values: discs },
      ...statFields
    ],
    skills: $(under.get('skill upgrade priority') ?? [])
      .find('img')
      .toArray()
      .map((i) => clean(($(i).attr('alt') ?? '').replace(/^.* - /, '').replace(/ Icon$/, '')))
  }
}

export function parseZzzBuild(html: string, characterId: string, url: string): Build {
  const $ = loadPage(html)
  const { nodes, character: name } = buildSection($, 2, /Best Builds?$/i)
  const variants: BuildVariant[] = []
  let summary = ''
  let skillOrder: string[] = []
  for (const { title, table } of tables($, nodes)) {
    if (/^W-Engine$/i.test(headOf($, table))) {
      const newer = newerZzzTable($, table, nodes)
      variants.push(fieldVariant(variantName(title, name, variants.length + 1), newer.fields))
      skillOrder = newer.skills
      summary ||= paragraphs($, $(table).nextAll().toArray())
      continue
    }
    if (!/^Best W-Engine/i.test(headOf($, table))) continue
    const fields: BuildField[] = []
    let inStats = false
    $(table)
      .find('tr')
      .each((_, row) => {
        const head = clean($(row).children('th').first().text())
        const cell = $(row).children('td').first()
        if (/^Best W-Engine/i.test(head)) fields.push({ label: 'W-Engine', values: links($, cell) })
        else if (/^Alt/i.test(head)) fields.push({ label: 'Alternatives', values: links($, cell) })
        else if (/^Drive Disc/i.test(head))
          fields.push({
            label: 'Drive Discs',
            values: (clean(lines($, cell).join(' ')).match(/.+?\(\d-pc\.?\)/gi) ?? []).map(clean)
          })
        else if (/Substats/i.test(head))
          fields.push({ label: 'Substats', values: [lines($, cell).join(', ')].filter(Boolean) })
        if (head) inStats = /Main Stats/i.test(head)
        const stat = inStats && /^(\d) ?: ?(.+)$/.exec(clean(cell.text()))
        if (stat) fields.push({ label: `Disc ${stat[1]}`, values: [stat[2]] })
      })
    variants.push(fieldVariant(variantName(title, name, variants.length + 1), fields))
    summary ||= paragraphs($, $(table).nextAll().toArray())
  }
  const skills = tables($, section($, 2, /Skill Priority/i)).find((t) =>
    /^Skill ?Priority/i.test(headOf($, t.table))
  )
  const rows = skills ? $(skills.table).find('tr').slice(1).toArray() : []
  const teams = tables($, section($, 2, /Best Teams?\b/i)).flatMap(({ title, table }) => {
    const [head, row] = $(table).find('tr').toArray()
    const bangboo = cellsOf($, head).last()
    if (!row || !/^Bangboo$/i.test(clean(bangboo.text()))) return []
    const members = cellsOf($, row)
      .slice(0, -1)
      .toArray()
      .map((c) => memberIn($, $(c)))
      .filter(Boolean)
    return [{ name: title || clean(cellsOf($, head).first().text()), members }]
  })
  return fieldBuild({
    source: SOURCE,
    characterId,
    url,
    html,
    variants,
    required: ['W-Engine', 'Drive Discs', 'Disc 4', 'Disc 5', 'Disc 6', 'Substats'],
    fields: [
      {
        label: 'Skill priority',
        values: skillOrder.length
          ? [skillOrder.join(' > ')]
          : priority(
              rows.map((r) => ({
                name: clean(cellsOf($, r).eq(0).text()),
                rank: stars(cellsOf($, r).eq(1).text())
              }))
            )
      }
    ],
    teams,
    summary
  })
}

/** Rows "1st | skill": the names in the order of the page. */
function ranked($: cheerio.CheerioAPI, nodes: AnyNode[], label: string): BuildField {
  const table = nodes.find(isTable)
  const rows = table ? $(table).find('tr').slice(1).toArray() : []
  return {
    label,
    values: rows.flatMap((r) => {
      const [rank, name] = cellsOf($, r).toArray()
      const text = name && lines($, $(name)).join(' ')
      return text && /\d|★/.test($(rank).text()) ? [text] : []
    })
  }
}

export function parseEfBuild(html: string, characterId: string, url: string): Build {
  const $ = loadPage(html)
  const { nodes, character: name } = buildSection($, 2, /(?:Best )?(?:Builds?|Build Guide)$/i)
  const gearSets = tables($, section($, 2, /Best Gear/i))
  const variants: BuildVariant[] = []
  for (const { title, tab, table } of tables($, nodes)) {
    if (!/^Best Weapon/i.test(headOf($, table))) continue
    const rows = $(table).find('tr').toArray()
    const gears = rows.findIndex((r) => /^Best Gears?$/i.test(clean($(r).text())))
    const weapon = cellsOf($, rows[1])
    const variant = variantName(title, name, variants.length + 1)
    // the same words with "Gear and Gear Set" in place of "Build"
    const set = gearSets
      .filter((g) => variantName(g.title.replace(/ Gear\b.*$/i, ''), name, 0) === variant)
      .map((g) => $(g.table).find('tr').toArray())
      .flatMap((r) => {
        const at = r.findIndex((x) => /^Gear Set$/i.test(clean($(x).text())))
        return at < 0 ? [] : (r[at + 1] ?? [])
      })[0]
    variants.push(
      fieldVariant(tab ? `${variant}: ${tab}` : variant, [
        { label: 'Weapon', values: links($, weapon.eq(0)) },
        { label: 'Essence priority', values: essences($, weapon.eq(1)) },
        {
          label: 'Gear',
          values:
            gears < 0
              ? []
              : rows
                  .slice(gears + 1)
                  .flatMap((r) => cellsOf($, r).toArray())
                  // cell by cell: the same kit can be worn twice
                  .flatMap((c) => links($, $(c)))
        },
        { label: 'Gear set', values: set ? links($, $(set)) : [] }
      ])
    )
  }
  const upgrades = section($, 2, /Skills? and Talents?/i)
  return fieldBuild({
    source: SOURCE,
    characterId,
    url,
    html,
    variants,
    required: ['Weapon', 'Essence priority', 'Gear'],
    fields: [
      ranked($, section($, 3, /Skills? Priority/i, upgrades), 'Skill priority'),
      ranked($, section($, 3, /Talents? Priority/i, upgrades), 'Talent priority')
    ],
    // newer operators have them here and no page of their own
    teams: parseEfTeams(html),
    summary: paragraphs($, nodes)
  })
}

/** "1. Pursuit": the numbered lines of the cell. */
const essences = ($: cheerio.CheerioAPI, cell: cheerio.Cheerio<AnyNode>): string[] =>
  lines($, cell).flatMap((l) => /^\d+\. ?(.+)$/.exec(l)?.[1] ?? [])

/** Page "X Team Comps" of Endfield: one team per row. Of the operators a cell gives a choice of, the first. */
export function parseEfTeams(html: string): Build['teams'] {
  const $ = loadPage(html)
  return tables($, section($, 2, /(?:Team Comps|Best Teams?)$/i)).flatMap(({ title, table }) => {
    const rows = $(table).find('tr').slice(1).toArray()
    return rows.flatMap((row, i) => {
      const members = cellsOf($, row)
        .toArray()
        .map((c) => memberIn($, $(c)))
        .filter(Boolean)
      if (members.length < 2) return []
      return [{ name: rows.length > 1 ? `${title} ${i + 1}` : title, members }]
    })
  })
}

/** Page with the teams of this operator; the menu links to those of all the others too. */
export function efTeamsUrl(
  html: string,
  isCharacter: (name: string) => boolean
): string | undefined {
  const $ = loadPage(html)
  return $('a')
    .toArray()
    .filter((a) => {
      const name = /^(.+?) (?:Best )?Team Comps$/i.exec(clean($(a).text()))?.[1]
      return name !== undefined && isCharacter(name)
    })
    .flatMap((a) => game8Url($(a).attr('href')) ?? [])[0]
}

export function parseSpBuild(html: string, characterId: string, url: string): Build {
  const $ = loadPage(html)
  const { nodes } = buildSection($, 2, /Best Builds?$/i)
  const variants: BuildVariant[] = []
  let summary = ''
  for (const { title, table } of tables($, nodes)) {
    if (!/^Slot ?Equipment/i.test(headOf($, table))) continue
    const fields = $(table)
      .find('tr')
      .slice(1)
      .toArray()
      .map((r) => ({
        label: clean(cellsOf($, r).eq(0).text()),
        values: links($, cellsOf($, r).eq(1))
      }))
    variants.push(fieldVariant(variantName(title, '', variants.length + 1), fields))
    summary ||= paragraphs($, $(table).nextAll().toArray())
  }
  const motives = tables($, section($, 2, /Best Motives?$/i)).flatMap(({ table }) => {
    const rows = $(table).find('tr').toArray()
    if (/^# ?Motive/i.test(headOf($, table)))
      return rows.slice(1).flatMap((r) => links($, cellsOf($, r).eq(1)).slice(0, 1))
    return links($, $(rows[0])).slice(0, 1)
  })
  const teams = tables($, section($, 2, /Best Teams?$/i)).flatMap(({ title, table }) => {
    if (!title) return []
    const cells = cellsOf($, $(table).find('tr')[0]).toArray()
    const members = cells.map((c) => memberIn($, $(c))).filter(Boolean)
    return members.length > 1 ? [{ name: title, members }] : []
  })
  return fieldBuild({
    source: SOURCE,
    characterId,
    url,
    html,
    variants,
    required: ['Epiphany', 'Implement Set'],
    fields: [{ label: 'Motives', values: [...new Set(motives)] }],
    teams,
    summary
  })
}

/** "1. Critical Chance %", "(About 60%)": a line in brackets is a note to the one before. */
function statOrder(list: string[]): string[] {
  const out: string[] = []
  for (const l of list) {
    if (l.startsWith('(') && out.length > 0) out.push(`${out.pop()} ${l}`)
    else out.push(l.replace(/^\d+\. ?/, ''))
  }
  return out
}

/** Cards of a deck: "Music Start 5" is the fifth version of a card; the same card twice is "×2". */
function deck($: cheerio.CheerioAPI, cell: cheerio.Cheerio<AnyNode>): string[] {
  const count = new Map<string, number>()
  cell.find('template').each((_, t) => {
    const name = clean(
      $($(t).html() ?? '')
        .find('a')
        .first()
        .text()
    ).replace(/ 0$/, '')
    if (name) count.set(name, (count.get(name) ?? 0) + 1)
  })
  return [...count].map(([name, n]) => (n > 1 ? `${name} ×${n}` : name))
}

export function parseCznBuild(
  html: string,
  characterId: string,
  url: string,
  character: string
): Build {
  const $ = loadPage(html)
  const { nodes: overview } = buildSection($, 3, /Build Overview$/i)
  const found = tables($, overview).filter((t) => /^Character ?Partner/i.test(headOf($, t.table)))
  const variants = found.map(({ tab, table }, i) => {
    const rows = $(table).find('tr').toArray()
    const under = (head: RegExp): cheerio.Cheerio<Element> => {
      const at = rows.findIndex((r) => head.test(clean($(r).text())))
      return cellsOf($, at < 0 ? undefined : rows[at + 1])
    }
    const numbered = (cell: cheerio.Cheerio<AnyNode>): boolean =>
      lines($, cell).some((l) => /^\d+\. /.test(l))
    const gear = under(/^Character ?Partner/i)
    // sets beside a numbered list of stats: some pages leave out the title of this row
    const fragments = cellsOf(
      $,
      rows.find((r) => cellsOf($, r).length === 2 && numbered(cellsOf($, r).eq(1)))
    )
    return fieldVariant(tab || `Build ${i + 1}`, [
      { label: 'Partner', values: links($, gear.eq(1)) },
      { label: 'Equipment', values: links($, gear.eq(2)) },
      { label: 'Memory Fragments', values: links($, fragments.eq(0)) },
      {
        label: 'Stat priority',
        values: statOrder(lines($, fragments.eq(1)))
      },
      { label: 'Cards', values: deck($, under(/^Cards/i)) }
    ])
  })
  // tables that are neither the menu nor a list of replacements ("Character | Explanation"); one per tab
  const teams = tables($, section($, 3, /Best Teams?$/i)).flatMap(({ table }) => {
    const [head, row] = $(table).find('tr').toArray()
    if (!row || /Jump to a Section|Explanation|Details/i.test(clean($(head).text()))) return []
    const members = cellsOf($, row)
      .toArray()
      .map((c) => memberIn($, $(c)))
      .filter(Boolean)
    // the page lists who goes with the character
    return members.length ? [{ name: 'Best team', members: [character, ...members] }] : []
  })
  teams.forEach((t, i) => {
    if (i > 0) t.name = `Best team ${i + 1}`
  })
  return fieldBuild({
    source: SOURCE,
    characterId,
    url,
    html,
    variants,
    required: ['Partner', 'Memory Fragments', 'Stat priority', 'Cards'],
    teams,
    summary: paragraphs(
      $,
      overview.filter((n) => !$(n).is('.a-footnote'))
    )
  })
}
