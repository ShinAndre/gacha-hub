import { ROSTER_ELSEWHERE } from '../../../shared/added-games'
import { slugOf } from '../../../shared/added-id'
import { initialsImage } from '../../../shared/imgUrl'
import { characterFinder, normalizeName } from '../../../shared/names'
import type { AddedGameId, Character, TierEntry, TierList } from '../../../shared/types'
import { HttpError } from '../../http'
import type { RosterEntry } from '../gachagg'
import { loadPage } from '../load-page'
import { readPageDate, requireWholePage } from '../page-date'
import { clean } from '../tier-label'
import { game8Hub, gachaggPage, getPage, notThere, type Hub } from './pages'
import { nameInAlt, parseGachaggTiers, slugFor, tierOf } from './tier'

/*
 * Games whose characters nobody lists, but somebody ranks: the tier list is their roster. gacha.gg does it by itself for
 * some games; the others were looked at one by one, and are in ROSTER_ELSEWHERE.
 */

type Rows = [tier: string, names: string[]][]
type Mode = TierList['modes'][number]

const entriesOf = (rows: Rows): Mode['entries'] =>
  rows.flatMap(([tier, names]) =>
    [...new Set(names)].map((name): TierEntry => ({
      characterId: slugFor(name),
      sourceName: name,
      tier
    }))
  )
const modeOf = (mode: string, rows: Rows): Mode => ({
  mode,
  tiers: [...new Set(rows.map(([tier]) => tier))],
  entries: entriesOf(rows)
})

/** With fewer the page changed. */
const MIN_NAMES = 5

/** "[Iron Sole Striker] Izuku Midoriya: Naturally, being the …" -> the name; a colon in the brackets is part of it. */
const beforeWords = (text: string): string =>
  clean(/^\s*(?:\[[^\]]*\])?[^:]*/.exec(text)?.[0] ?? text)

/** Pocket Gamer: a section for each tier, with its characters in a list, or in bold above the words about them. */
export function parsePocketGamerRanking(html: string, url: string): TierList {
  requireWholePage('PocketGamer', html)
  const $ = loadPage(html)
  const rows: Rows = []
  $('h2').each((_, h) => {
    const tier = tierOf(clean($(h).text()).replace(/^\d+\s+/, ''))
    if (!tier) return
    const body = $(h).next('.list-body')
    const items = body.children('li').toArray()
    const names = (items.length > 0 ? items : body.children('strong').toArray())
      .map((e) => beforeWords($(e).text()))
      .filter((n) => n && n.length <= 80)
    if (names.length === 0)
      throw new Error(`PocketGamer: no names in tier ${tier} (layout changed?)`)
    rows.push([tier, names])
  })
  const mode = modeOf('Overall', rows)
  if (rows.length < 3 || mode.entries.length < MIN_NAMES)
    throw new Error('PocketGamer: no tier list in the page (layout changed?)')
  const sourceUpdated = readPageDate(html)
  return {
    source: 'PocketGamer',
    sourceUrl: url,
    modes: [mode],
    ...(sourceUpdated ? { sourceUpdated } : {})
  }
}

/** Game8: "Tier | Digimon" with a tier in each row, and pictures or a list of names beside it. */
export function parseGame8Ranking(html: string): Rows {
  requireWholePage('Game8', html)
  const $ = loadPage(html)
  $('template').remove()
  $('br').replaceWith('\n')
  for (const table of $('.archive-style-wrapper').first().find('table').toArray()) {
    const rows = $(table)
      .find('tr')
      .toArray()
      .flatMap((r): Rows => {
        const cells = $(r).children('th, td').toArray()
        if (cells.length !== 2) return []
        const labels = [
          ...$(cells[0])
            .find('img')
            .toArray()
            .map((i) => $(i).attr('alt') ?? ''),
          $(cells[0]).text()
        ]
        const tier = labels.map(tierOf).find(Boolean)
        if (!tier) return []
        const pictures = $(cells[1])
          .find('img')
          .toArray()
          .map((i) => nameInAlt($(i).attr('alt')))
        const names = pictures.length > 0 ? pictures : $(cells[1]).text().split(/[・•]/)
        return [[tier, names.map(clean).filter(Boolean)]]
      })
    if (rows.length >= 3) return rows
  }
  throw new Error('Game8: no tier list in the page (layout changed?)')
}

/** "Best SP Support Tier List" -> "SP Support"; lists of things that are no characters are left out. */
export function rankingLinks(links: Hub['links']): Map<string, string> {
  const out = new Map<string, string>()
  for (const { text, url } of links) {
    const about = /^Best (.+) Tier List$/i.exec(text)?.[1]
    if (about && !/card|weapon|equip|skill|item|artifact/i.test(about))
      out.set(about.replace(/\s+Digimon$/i, ''), url)
  }
  return out
}

async function game8Ranking(game: AddedGameId): Promise<TierList> {
  const hub = await game8Hub(game, slugOf(game).replace(/-/g, ' '), [])
  const pages = [...rankingLinks(hub.links)]
  if (pages.length === 0) throw notThere('Tier list', hub.url)
  const read = await Promise.all(
    pages.map(async ([mode, url]) => {
      const html = await getPage(url)
      return { mode: modeOf(mode, parseGame8Ranking(html)), updated: readPageDate(html) }
    })
  )
  // the oldest: the list is as recent as its oldest part
  const sourceUpdated = read.flatMap((r) => r.updated ?? []).sort()[0]
  return {
    source: 'Game8',
    sourceUrl: pages[0][1],
    modes: read.map((r) => r.mode),
    ...(sourceUpdated ? { sourceUpdated } : {})
  }
}

/** The ranking that stands in for the roster of a game; null for a game that has none. */
export async function rankingOf(game: AddedGameId): Promise<TierList | null> {
  const site = ROSTER_ELSEWHERE[slugOf(game)]
  if (site === 'Game8') return game8Ranking(game)
  if (site === 'PocketGamer') {
    const url = `https://www.pocketgamer.com/${slugOf(game)}/tier-list/`
    return parsePocketGamerRanking(await getPage(url), url)
  }
  return null
}

/** The ranking with the ids of the roster, for the day gacha.gg has one with ids of its own. */
export function withIdsOf(list: TierList, chars: Character[]): TierList {
  const find = characterFinder(chars, {})
  return {
    ...list,
    modes: list.modes.map((m) => ({
      ...m,
      entries: m.entries.map((e) => ({
        ...e,
        characterId: find(e.sourceName)?.character.id ?? null
      }))
    }))
  }
}

/** Characters of a game gacha.gg has no roster of. Throws `notThere` when nobody ranks them either. */
export async function rankedEntries(game: AddedGameId): Promise<RosterEntry[]> {
  let list = await rankingOf(game)
  let pictures = new Map<string, string>()
  if (!list) {
    const url = gachaggPage(game, 'tier-list')
    let html: string
    try {
      html = await getPage(url)
    } catch (e) {
      if (e instanceof HttpError && e.status === 404) throw notThere('Characters', url)
      throw e
    }
    list = parseGachaggTiers(html, url)
    pictures = picturesOf(html)
  }
  const out = new Map<string, RosterEntry>()
  for (const { sourceName: name } of list.modes.flatMap((m) => m.entries)) {
    const slug = slugFor(name)
    if (out.has(slug) || !normalizeName(name)) continue
    const icon = pictures.get(name) ?? initialsImage(name)
    out.set(slug, { slug, name, icon, art: icon, rarity: 0, ranked: true })
  }
  return [...out.values()]
}

/** Pictures of the names in a tier list of gacha.gg; some have only a letter. */
function picturesOf(html: string): Map<string, string> {
  const $ = loadPage(html)
  const out = new Map<string, string>()
  $('main section li').each((_, li) => {
    const name = clean($(li).find('span[title]').attr('title'))
    const src = $(li).find('img').attr('src') ?? ''
    const path = /(?:^|url=)(\/img\/[\w./'()-]+\.webp)/.exec(src.replace(/%2F/gi, '/'))?.[1]
    if (name && path) out.set(name, `https://www.gacha.gg${path}`)
  })
  return out
}
