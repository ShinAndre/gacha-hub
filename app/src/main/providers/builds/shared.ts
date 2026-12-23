import type * as cheerio from 'cheerio'
import type { AnyNode, Element } from 'domhandler'
import type { Build, BuildField, BuildVariant } from '../../../shared/types'
import { readPageDate } from '../page-date'

const SUMMARY_MAX = 500

export const clean = (s: string): string => s.replace(/\s+/g, ' ').trim()

/** Shortened at a word when it is long. */
export function shorten(text: string, max = SUMMARY_MAX): string {
  return text.length > max ? `${text.slice(0, max).replace(/\s+\S*$/, '')}…` : text
}

/** A variant with only labelled fields: the lists of Star Rail stay empty. Fields without values are left out. */
export function fieldVariant(name: string, fields: BuildField[]): BuildVariant {
  return {
    name,
    weapons: [],
    sets: [],
    planars: [],
    mainStats: {},
    subStats: [],
    fields: fields.filter((f) => f.values.length > 0)
  }
}

/** The page is whole but says nothing about a build: a character not released yet, or one with nothing to train. */
export class NoBuildError extends Error {
  constructor(source: string) {
    super(`${source}: no build for this character yet`)
    this.name = 'NoBuildError'
  }
}

export interface FieldBuild {
  source: string
  characterId: string
  url: string
  html: string
  variants: BuildVariant[]
  /** the same for every variant */
  fields?: BuildField[]
  teams?: Build['teams']
  summary: string
}

/** Throws when no variant says anything: the page has no build, and the saved one must stay. */
export function fieldBuild(b: FieldBuild): Build {
  const variants = b.variants.filter((v) => v.fields?.length)
  const fields = (b.fields ?? []).filter((f) => f.values.length > 0)
  if (variants.length === 0) throw new Error(`${b.source}: the page has no build (layout changed?)`)
  const sourceUpdated = readPageDate(b.html)
  return {
    characterId: b.characterId,
    source: b.source,
    sourceUrl: b.url,
    weapons: [],
    sets: [],
    planars: [],
    mainStats: {},
    subStats: [],
    variants,
    fields,
    skillPriority: null,
    teams: b.teams ?? [],
    summary: shorten(b.summary),
    ...(sourceUpdated ? { sourceUpdated } : {})
  }
}

/** What follows the first heading that matches, up to the next one of the same or a higher level. */
export function section(
  $: cheerio.CheerioAPI,
  level: 2 | 3 | 4,
  title: RegExp,
  from?: AnyNode[]
): AnyNode[] {
  const start = (from ? $(from).filter(`h${level}`) : $(`h${level}`))
    .filter((_, h) => title.test(clean($(h).text())))
    .first()
  return start.nextUntil(['h2', 'h3', 'h4'].slice(0, level - 1).join(', ')).toArray()
}

/** Lines of a cell without its pop-ups: they end at a <br> or at a box, not where the page wraps its text. */
export function lines($: cheerio.CheerioAPI, cell: cheerio.Cheerio<AnyNode>): string[] {
  const c = cell.clone()
  c.find('template').remove()
  c.find('br, div, p, li, hr').each((_, e) => {
    $(e).before('\u0001').after('\u0001')
  })
  return c.text().split('\u0001').map(clean).filter(Boolean)
}

/** Paragraphs up to the first table or heading, without lone links to other pages. */
export function paragraphs($: cheerio.CheerioAPI, nodes: AnyNode[]): string {
  const out: string[] = []
  for (const n of nodes) {
    if ($(n).is('h2, h3, h4, table')) break
    if (!$(n).is('p')) continue
    const text = clean($(n).text())
    if (text && text !== clean($(n).find('a').text())) out.push(text)
  }
  return out.join(' ')
}

export const cellsOf = (
  $: cheerio.CheerioAPI,
  row: AnyNode | undefined
): cheerio.Cheerio<Element> => $(row ? [row] : []).children('th, td')
