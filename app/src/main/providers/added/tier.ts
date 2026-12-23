import type { AnyNode, Element } from 'domhandler'
import { characterFinder } from '../../../shared/names'
import { parseSourceDate } from '../../../shared/freshness'
import type { Character, TierEntry, TierList } from '../../../shared/types'
import { loadPage } from '../load-page'
import { readPageDate, requireWholePage } from '../page-date'
import { clean, isTier } from '../tier-label'

type Mode = TierList['modes'][number]

/** Id of a character known by its name alone. */
export const slugFor = (name: string): string =>
  name
    .normalize('NFD')
    .replace(/[\u0300-\u036f'’"]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-|-$/g, '')

/**
 * gacha.gg: a list under each heading, in sections S to D whose links lead to the characters. A game without pages of its
 * characters has their names alone.
 */
export function parseGachaggTiers(html: string, url: string): TierList {
  requireWholePage('gacha.gg', html)
  const $ = loadPage(html)
  const modes: Mode[] = []
  const linked = $('main section li a[href*="/characters/"]').length > 0
  let title = ''
  $('main')
    .find('h2, section')
    .each((_, e) => {
      if (e.tagName === 'h2') {
        title = clean($(e).text())
        return
      }
      // the moves of the last days and the words about each character are no list
      if ($(e).closest('details').length > 0 || /^What each|^How this/i.test(title)) return
      const tier = clean($(e).find('h3').first().text())
      if (!isTier(tier)) return
      const named = linked
        ? []
        : $(e)
            .find('li')
            .toArray()
            .flatMap((li): TierEntry[] => {
              // the first title is the name, another says "New on the list"
              const sourceName = clean($(li).find('span[title]').first().attr('title'))
              return sourceName ? [{ characterId: slugFor(sourceName), sourceName, tier }] : []
            })
      const links = $(e)
        .find('li a[href*="/characters/"]')
        .toArray()
        .flatMap((a): TierEntry[] => {
          const id = /\/characters\/([^/?#]+)$/.exec($(a).attr('href') ?? '')?.[1]
          const sourceName = clean($(a).attr('aria-label') ?? $(a).text())
          return id && sourceName ? [{ characterId: decodeURIComponent(id), sourceName, tier }] : []
        })
      const entries = linked ? links : named
      if (entries.length === 0) return
      const name = /^Tier list$/i.test(title) ? 'Overall' : title
      let mode = modes.find((m) => m.mode === name)
      if (!mode) modes.push((mode = { mode: name, tiers: [], entries: [] }))
      if (!mode.tiers.includes(tier)) mode.tiers.push(tier)
      mode.entries.push(...entries)
    })
  if (modes.length === 0) throw new Error('gacha.gg: no tier list in the page (layout changed?)')
  const day = /Updated (\d{1,2}) ([A-Za-z]+) (\d{4})/.exec(clean($('main header').first().text()))
  const sourceUpdated = day ? parseSourceDate(`${day[2]} ${day[1]}, ${day[3]}`) : undefined
  return { source: 'gacha.gg', sourceUrl: url, modes, ...(sourceUpdated ? { sourceUpdated } : {}) }
}

/** "SS-Tier", "A+ Rank Icon", "Tier 1.5", "Genshin - SS" */
export function tierOf(text: string): string | null {
  const t = clean(text)
    .replace(/\b(?:Icon|Image)\b/gi, '')
    .replace(/^.* - /, '')
    .trim()
  const label = /^(?:Tier\s*)(\d(?:\.\d)?\+?)$/i.exec(t)
    ? t.replace(/^Tier\s*/i, 'T')
    : t.replace(/[\s-]*(?:Tier|Rank)$/i, '').trim()
  return isTier(label) ? label : null
}

/** Name in the alternative text of a picture: "Genshin Impact - Aino Image", "Iuno Icon". */
export const nameInAlt = (alt: string | undefined): string =>
  clean(alt)
    .replace(/^.{2,40}? - /, '')
    .replace(/\s*(?:Icon|Image|Show)$/i, '')

/** Below this share of known characters a table ranks something else. */
const KNOWN_SHARE = 0.6
const MIN_ENTRIES = 5

/**
 * A tier list of Game8 in one of the two forms it has: tables with a tier in front of each row, a column for each role;
 * or headings "SS Tier", "S Rank Main DPS Characters" above tables that start with the character. Only characters of the
 * roster make a list: other tables look the same.
 */
export function parseGame8Tiers(html: string, url: string, chars: Character[]): TierList {
  requireWholePage('Game8', html)
  const $ = loadPage(html)
  $('br').replaceWith(' ')
  const find = characterFinder(chars, {})
  /** "Kitasan Black (Crane's Ambition)": the outfit is in brackets, the character is the one of the roster. */
  const known = (name: string): Character | undefined =>
    (find(name) ?? find(name.replace(/\s*\(.*$/, '')))?.character
  const named = (names: string[]): string | undefined =>
    names.find((n) => n && known(n)) ?? names.find(Boolean)
  /** What a cell names: a link, or a picture outside links, is one character. */
  const namesIn = (cell: AnyNode): string[] => {
    const links = $(cell).find('a').toArray()
    const alone = $(cell)
      .find('img')
      .toArray()
      .filter((i) => $(i).closest('a').length === 0)
    return [...links, ...alone].flatMap((e) => {
      const imgs = $(e).is('img') ? [e] : $(e).find('img').toArray()
      const alts = imgs.map((i) => $(i).attr('alt'))
      const text = $(e).clone()
      // the pop-up begins with the whole name: the text of a picture ends at the first apostrophe
      const popup = /^[^()]+(?:\([^()]*\))?/.exec(clean(text.find('template').first().text()))?.[0]
      text.find('template').remove()
      const whole = alts.some((a) => a?.includes('(') && !a.includes(')')) ? (popup ?? '') : ''
      return (
        named([clean(whole), clean(text.text()), ...alts.map(nameInAlt), ...alts.map(clean)]) ?? []
      )
    })
  }
  const root = $('.archive-style-wrapper').first()
  const tidy = (title: string): string =>
    clean(
      title
        .replace(/\(.*?\)/g, ' ')
        .replace(/\b(?:Best|Tier List|Characters?|Heroes|Trainees?|for)\b/gi, ' ')
        .replace(/\b(?:Version|Ver\.?)?\s*\d+\.\d+\b/gi, ' ')
        .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')
    )

  const modes: Mode[] = []
  const isList = (all: string[]): boolean => {
    const found = all.filter(known).length
    return found >= MIN_ENTRIES && found >= all.length * KNOWN_SHARE
  }
  const add = (name: string, rows: [tier: string, names: string[]][]): void => {
    const entries: TierEntry[] = []
    for (const [tier, names] of rows)
      for (const sourceName of names)
        if (!entries.some((e) => e.sourceName === sourceName && e.tier === tier))
          entries.push({
            characterId: known(sourceName)?.id ?? null,
            sourceName,
            tier,
            ...(!find(sourceName) && known(sourceName) ? { note: [sourceName] } : {})
          })
    if (entries.length === 0) return
    const base = name || 'Overall'
    let mode = base
    for (let n = 2; modes.some((m) => m.mode === mode); n++) mode = `${base} ${n}`
    modes.push({ mode, tiers: [...new Set(entries.map((e) => e.tier))], entries })
  }

  /** Title of the tab a table is in, when it is in one. */
  const tabOf = (table: Element): string => {
    const panel = $(table).closest('.a-tabPanel')
    const tabs = panel.closest('.a-tabContainer').children('.a-tabs').children('.a-tab')
    return clean(tabs.eq(panel.index()).text())
  }
  let heading = ''
  root.find('h2, h3, h4, table').each((_, e) => {
    if (e.tagName !== 'table') {
      heading = clean($(e).text())
      return
    }
    const rows = $(e)
      .find('tr')
      .toArray()
      .map((r) => $(r).children('th, td').toArray())
    const labelOf = (cell: Element | undefined): string | null =>
      cell?.tagName === 'th'
        ? ([
            ...$(cell)
              .find('img')
              .toArray()
              .map((i) => $(i).attr('alt') ?? ''),
            $(cell).text()
          ]
            .map(tierOf)
            .find(Boolean) ?? null)
        : null
    const tiers = rows.filter((r) => r.length > 1 && labelOf(r[0]))
    if (tiers.length < 3) return
    const first = rows.indexOf(tiers[0])
    const above = rows.slice(0, first).filter((r) => r.every((c) => c.tagName === 'th'))
    const head = above.findLast((r) => r.length === tiers[0].length)
    const title = above.findLast((r) => r.length === 1)?.[0]
    const columns = Math.max(...tiers.map((r) => r.length))
    // a role may have few characters: the whole table says what it is about
    if (!isList(tiers.flatMap((r) => r.slice(1).flatMap(namesIn)))) return
    for (let i = 1; i < columns; i++) {
      const column = tidy(clean($(head?.[i] ? [head[i]] : []).text()))
      const single = columns === 2
      const name = [tabOf(e), single ? '' : column].filter(Boolean).join(': ')
      add(
        name || tidy($(title ? [title] : []).text()) || tidy(heading),
        tiers.map((r) => [labelOf(r[0])!, r[i] ? namesIn(r[i]) : []])
      )
    }
  })

  if (modes.length === 0) {
    const lists = new Map<string, [string, string[]][]>()
    let part = ''
    root.find('h2, h3, h4').each((_, h) => {
      const text = clean($(h).text())
      const said = /^(\S{1,4})[- ](?:Tier|Rank)\b(.*)$/i.exec(text)
      const tier = said && tierOf(`${said[1]} Tier`)
      if (!tier) {
        if (h.tagName === 'h2') part = tidy(text)
        return
      }
      const names = $(h)
        .nextUntil('h2, h3, h4')
        .filter('table')
        .find('tr')
        .toArray()
        .flatMap((r) => {
          const cell = $(r).children('td').toArray()[0]
          const name = cell && namesIn(cell)[0]
          return name && known(name) ? [name] : []
        })
      const mode = tidy(said[2]) || part
      if (names.length > 0) lists.set(mode, [...(lists.get(mode) ?? []), [tier, names]])
    })
    for (const [mode, rows] of lists) if (isList(rows.flatMap(([, n]) => n))) add(mode, rows)
  }
  if (modes.length === 0) throw new Error('Game8: no tier list in the page (layout changed?)')
  const sourceUpdated = readPageDate(html)
  return { source: 'Game8', sourceUrl: url, modes, ...(sourceUpdated ? { sourceUpdated } : {}) }
}
