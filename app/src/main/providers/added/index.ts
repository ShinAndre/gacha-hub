import {
  ROSTER_ELSEWHERE,
  rosterLabel,
  type AddedGame,
  type BuildCount,
  type CatalogueGame,
  type GamePreview
} from '../../../shared/added-games'
import { slugOf } from '../../../shared/added-id'
import type { FarmingGuide, GuideTopic } from '../../../shared/guides'
import { SKILLS_OF_ADDED } from '../../../shared/skills-label'
import { isStale } from '../../../shared/freshness'
import { characterFinder } from '../../../shared/names'
import {
  BuildIndexSchema,
  CharacterListSchema,
  BannerReportSchema,
  CodeReportSchema,
  FarmingGuideSchema,
  TierListSchema
} from '../../../shared/schemas'
import type { AddedGameId, Build, Character } from '../../../shared/types'
import { fetchText, HttpError } from '../../http'
import { NoBuildError } from '../builds/shared'
import { parseGame8Codes } from '../codes-game8'
import { readBanners } from '../banners/gachagg'
import { parseGachaggCodes } from '../codes-gachagg'
import { readGuide } from '../farming'
import { gachaggUrl } from '../gachagg'
import { loadPage } from '../load-page'
import { requireWholePage } from '../page-date'
import { youtubeSkills } from '../skills-youtube'
import type { Provider } from '../types'
import { parseGachaggBuild, parseGame8AnyBuild } from './build'
import { getCatalogue, OWN } from './catalogue'
import {
  articleLinks,
  characterPage,
  gachaggPage,
  game8Hub,
  getPage,
  isBuildsLink,
  isCodesLink,
  isTierLink,
  mostLinked,
  notThere,
  type Hub
} from './pages'
import { rankingOf, withIdsOf } from './ranked'
import { addedCharacters, rosterEntries, samplesOf, toCharacters } from './roster'
import { nameInAlt, parseGachaggTiers, parseGame8Tiers } from './tier'

const roster = async (game: AddedGameId): Promise<Character[]> =>
  toCharacters(game, await rosterEntries(game), null)

async function hubOf({ id, name }: Pick<AddedGame, 'id' | 'name'>): Promise<Hub> {
  const others = await getCatalogue().catch(() => [])
  return game8Hub(id, name, [
    ...others,
    ...[...OWN].map((slug) => ({ id: `x-${slug}`, name: slug.replace(/-/g, ' ') }))
  ])
}

/** The article of Game8 about something, or `notThere`. */
async function articleOf(
  game: Pick<AddedGame, 'id' | 'name'>,
  what: string,
  is: (text: string) => boolean
): Promise<{ url: string; html: string }> {
  const hub = await hubOf(game)
  const url = mostLinked(hub.links, is)
  if (!url) throw notThere(what, hub.url)
  return { url, html: await getPage(url) }
}

/**
 * Nobody chose these pages of Game8, and each game has its own: one that lists things in another way ("9.5/10 Heroes") has
 * nothing for the app, which is no change of the site to warn about.
 */
function ifListed<T>(what: string, url: string, read: () => T): T {
  try {
    return read()
  } catch (e) {
    if (!(e instanceof Error) || !/: no (?:tier list|active code)/.test(e.message)) throw e
    console.warn(`${url}: ${e.message}`)
    throw notThere(what, url)
  }
}

/** "Aino", "Aemeath Best Build", "Shinku Build and Teams" -> the name */
const buildOf = (text: string): string =>
  nameInAlt(text)
    .replace(/(?:'s)?\s+(?:Best\s+)?(?:Builds?|Guide)\b.*$/i, '')
    .trim()

/** Build pages of Game8 by the name of the character, from the page of all the builds and from the first page. */
export function buildIndex(links: Hub['links'], chars: Character[]): Record<string, string> {
  const find = characterFinder(chars, {})
  const out: Record<string, string> = {}
  // those that say "Build" first: a bare name may lead to another page about the character
  const [sure, maybe] = [links.filter((l) => /\bbuilds?\b/i.test(l.text)), links]
  for (const { text, url } of [...sure, ...maybe]) {
    const found = find(buildOf(text))
    if (found) out[found.character.name] ??= url
  }
  return out
}

const PREMIUM =
  /primogem|astrite|annulith|jade|crystal|quartz|gems?\b|diamond|carat|pyroxene|skystone|plumule|prism|dust|fates?\b|tides?\b|pull|summon|free .*characters?|spend|currenc|best things to buy/i
const FARMING =
  /\bfarm(?:ing)?\b|\bstamina\b|\bcurrenc(?:y|ies)\b|\bspend(?:ing)?\b|\bdailies\b|^daily (?:quests|activities|commissions|tasks)|^all free characters$/i
const NOT_FARMING =
  /tier list|teams?\b|reroll|builds?\b|codes?\b|support|\bSS?R\b|increased|sale|maker|\.\.\.|artifact routes|guidelines|\bcup\b/i
/** A page that nobody has changed for so long describes another state of the game. */
const LEFT_DAYS = 365
const MOST: Record<GuideTopic, number> = { premium: 3, resources: 4, routine: 1 }

/** The articles about farming among the links of the first page, a few for each topic. */
export function farmingEntries(
  links: Hub['links']
): [title: string, topic: GuideTopic, url: string][] {
  const out: [string, GuideTopic, string][] = []
  for (const { text, url } of links) {
    if (!FARMING.test(text) || NOT_FARMING.test(text) || out.some((e) => e[2] === url)) continue
    const topic: GuideTopic = /dailies|^daily/i.test(text)
      ? 'routine'
      : PREMIUM.test(text)
        ? 'premium'
        : 'resources'
    if (out.filter((e) => e[1] === topic).length < MOST[topic]) out.push([text, topic, url])
  }
  return out
}

const GACHAGG_GUIDES: [title: string, topic: GuideTopic, page: string][] = [
  ['Who to start with', 'premium', 'reroll'],
  ['Progression', 'resources', 'progression'],
  ['Game modes', 'routine', 'modes']
]

/**
 * The page keeps its words apart with styles alone, and writes the numbers of its lists itself: 1, 2, 3... Another number
 * at the start of a line says something.
 */
export function spaced(html: string): string {
  let line = 0
  return html
    .replace(
      /<[ou]l\b|(<li\b[^>]*>(?:\s*<[^>]+>)*\s*)(\d{1,2})(?=\s*<\/)|<li\b/g,
      (all, before: string | undefined, number: string) => {
        line = /^<[ou]l/.test(all) ? 0 : line + 1
        return before !== undefined && Number(number) === line ? before : all
      }
    )
    .replace(/></g, '> <')
}

async function gachaggGuide(game: AddedGameId): Promise<FarmingGuide> {
  const there: typeof GACHAGG_GUIDES = []
  let missing: unknown
  for (const entry of GACHAGG_GUIDES)
    try {
      await getPage(gachaggPage(game, entry[2]))
      there.push(entry)
    } catch (e) {
      if (!(e instanceof HttpError) || e.status === undefined || e.status >= 500) throw e
      missing = e
    }
  if (there.length === 0) throw missing
  return readGuide(
    { name: 'gacha.gg', base: gachaggPage(game, ''), root: 'main article' },
    there,
    async (url) => spaced(await getPage(url))
  )
}

/** Every source an added game may have. Those the game is not on answer "not found". */
export function addedProviders(game: Pick<AddedGame, 'id' | 'name'>): Provider<unknown>[] {
  const { id } = game
  const provider = <T>(p: Omit<Provider<T>, 'id' | 'game'> & { part: string }): Provider<T> => {
    const { part, ...rest } = p
    return { ...rest, id: `${id}.${part}`, game: id }
  }
  const tierUrl = gachaggPage(id, 'tier-list')
  const codesUrl = gachaggPage(id, 'codes')
  const game8 = 'https://game8.co/games'
  return [
    provider({
      part: 'characters',
      kind: 'characters',
      label: rosterLabel(id),
      sourceUrl: gachaggUrl(slugOf(id)),
      schema: CharacterListSchema,
      fetch: () => addedCharacters(id)
    }),
    provider({
      part: 'tier.gachagg',
      kind: 'tier',
      label: 'gacha.gg',
      sourceUrl: tierUrl,
      schema: TierListSchema,
      fetch: async () => parseGachaggTiers(await getPage(tierUrl), tierUrl)
    }),
    provider({
      part: 'tier.game8',
      kind: 'tier',
      label: 'Game8',
      sourceUrl: game8,
      schema: TierListSchema,
      fetch: async () => {
        const chars = await roster(id)
        const ranking = ROSTER_ELSEWHERE[slugOf(id)] === 'Game8' ? await rankingOf(id) : null
        let list = ranking && withIdsOf(ranking, chars)
        if (!list) {
          const { url, html } = await articleOf(game, 'Tier list', isTierLink)
          list = ifListed('Tier list', url, () => parseGame8Tiers(html, url, chars))
        }
        // Game8 left some games years ago: better no list than one of then
        if (isStale(list.sourceUpdated, new Date().toISOString(), LEFT_DAYS))
          throw notThere('Up-to-date tier list', list.sourceUrl)
        return list
      }
    }),
    ...(ROSTER_ELSEWHERE[slugOf(id)] === 'PocketGamer'
      ? [
          provider({
            part: 'tier.pocketgamer',
            kind: 'tier',
            label: 'PocketGamer',
            sourceUrl: `https://www.pocketgamer.com/${slugOf(id)}/tier-list/`,
            schema: TierListSchema,
            fetch: async () => withIdsOf((await rankingOf(id))!, await roster(id))
          })
        ]
      : []),
    provider({
      part: 'builds',
      kind: 'build',
      label: 'gacha.gg and Game8 (builds)',
      sourceUrl: game8,
      schema: BuildIndexSchema,
      fetch: async () => {
        // the pages of gacha.gg need no index: only what Game8 adds is in it, and a game may not be there
        const links = await (async () => {
          const hub = await hubOf(game)
          const pages = [isBuildsLink, isTierLink].map((is) => mostLinked(hub.links, is))
          const found: Hub['links'] = []
          for (const url of pages) {
            if (!url) continue
            const html = await getPage(url)
            requireWholePage('Game8', html)
            found.push(...articleLinks(loadPage(html), '.archive-style-wrapper'))
          }
          return [...found, ...hub.links]
        })().catch((e): Hub['links'] => {
          if (e instanceof HttpError && e.status === 404) return []
          throw e
        })
        return buildIndex(links, await roster(id))
      }
    }),
    provider({
      part: 'codes.gachagg',
      kind: 'codes',
      label: 'gacha.gg',
      sourceUrl: codesUrl,
      schema: CodeReportSchema,
      fetch: async () => parseGachaggCodes(await getPage(codesUrl))
    }),
    provider({
      part: 'codes.game8',
      kind: 'codes',
      label: 'Game8',
      sourceUrl: game8,
      schema: CodeReportSchema,
      fetch: async () => {
        const { url, html } = await articleOf(game, 'Codes', isCodesLink)
        return ifListed('Codes', url, () => parseGame8Codes(html))
      }
    }),
    provider({
      part: 'banners.gachagg',
      kind: 'banners',
      label: 'gacha.gg',
      sourceUrl: gachaggPage(id, 'banners'),
      schema: BannerReportSchema,
      fetch: async (_known, _note, saved) => readBanners(slugOf(id), getPage, await saved?.())
    }),
    provider({
      part: 'farming.game8',
      kind: 'farming',
      label: 'Game8 (farming)',
      sourceUrl: game8,
      schema: FarmingGuideSchema,
      fetch: async () => {
        const hub = await hubOf(game)
        const entries = farmingEntries(hub.links)
        if (entries.length === 0) throw notThere('Farming guides', hub.url)
        const guide = await readGuide(
          { name: 'Game8', base: '', root: '.archive-style-wrapper' },
          entries,
          getPage
        )
        // nobody chose these pages: those with nothing to read, or left years ago, are not shown
        const now = new Date().toISOString()
        const pages = guide.pages.filter(
          (p) => p.sections.length > 0 && !isStale(p.sourceUpdated, now, LEFT_DAYS)
        )
        if (pages.length === 0) throw notThere('Up-to-date farming guides', hub.url)
        return { ...guide, pages }
      }
    }),
    provider({
      part: 'farming.gachagg',
      kind: 'farming',
      label: 'gacha.gg (guides)',
      sourceUrl: gachaggPage(id, 'progression'),
      schema: FarmingGuideSchema,
      fetch: () => gachaggGuide(id)
    }),
    ...(SKILLS_OF_ADDED.has(slugOf(id)) ? [youtubeSkills(id)] : [])
  ] as Provider<unknown>[]
}

/**
 * Build of a character of an added game: that of gacha.gg or, where its page has none, that of Game8 (`other`, its page
 * there).
 */
export async function addedBuild(
  html: string,
  character: Character,
  url: string,
  chars: Character[],
  getText: (url: string) => Promise<string>,
  other: string | undefined
): Promise<Build> {
  let build: Build
  try {
    build = parseGachaggBuild(html, character, url)
  } catch (e) {
    if (!(e instanceof NoBuildError) || !other) throw e
    build = parseGame8AnyBuild(await getText(other), character, other, chars)
  }
  const find = characterFinder([character], {})
  return { ...build, teams: build.teams.filter((t) => t.members.some((m) => find(m))) }
}

/** Build pages of the game looked at last, to count what is in them. */
let counting: { id: AddedGameId; chars: Character[]; pages: [name: string, url: string][] } | null =
  null
/** Pages read before the count is told: when nobody waits for it any more, no others are. */
const COUNTED_AT_ONCE = 5

/**
 * Builds in the next pages of Game8, from page `from`: some are about a character without a build yet. Null when another
 * game is being looked at. Throws when a page does not answer: the count would be wrong.
 */
export async function countBuilds(id: AddedGameId, from: number): Promise<BuildCount | null> {
  if (counting?.id !== id) return null
  const { chars, pages } = counting
  const some = pages.slice(from, from + COUNTED_AT_ONCE)
  const found = await Promise.all(
    some.map(async ([name, url]) => {
      const c = chars.find((o) => o.name === name)
      let html: string
      try {
        html = await fetchText(url)
      } catch (e) {
        if (e instanceof HttpError && e.status === 404) return false
        throw e
      }
      try {
        return Boolean(c && parseGame8AnyBuild(html, c, url, chars))
      } catch {
        return false
      }
    })
  )
  return {
    pages: pages.length,
    next: from + some.length,
    found: found.filter(Boolean).length
  }
}

/** What the sources have about a game of the catalogue; null when they have no characters: there is nothing to add. */
export async function previewGame(game: CatalogueGame): Promise<GamePreview | null> {
  const providers = addedProviders(game)
  const read = async (part: string): Promise<unknown> => {
    try {
      return await providers.find((p) => p.id === `${game.id}.${part}`)!.fetch()
    } catch (e) {
      // a site that does not answer now may tomorrow: only the characters are needed
      console.warn(`${game.id}.${part}: ${e instanceof Error ? e.message : String(e)}`)
      return null
    }
  }
  let chars: Character[]
  try {
    chars = (await providers[0].fetch()) as Character[]
  } catch (e) {
    if (e instanceof HttpError && e.status === 404) return null
    throw e
  }
  const [tierA, tierB, tierC, index, codesA, codesB, guidesA, guidesB, ownBuilds] =
    await Promise.all([
      read('tier.gachagg'),
      read('tier.game8'),
      ROSTER_ELSEWHERE[slugOf(game.id)] === 'PocketGamer' ? read('tier.pocketgamer') : null,
      read('builds') as Promise<Record<string, string> | null>,
      read('codes.gachagg') as Promise<{ active: { code: string }[] } | null>,
      read('codes.game8') as Promise<{ active: { code: string }[] } | null>,
      read('farming.game8') as Promise<FarmingGuide | null>,
      read('farming.gachagg') as Promise<FarmingGuide | null>,
      Promise.all(
        samplesOf(chars).map(async (c) => {
          const url = characterPage(game.id, c.id)
          return getPage(url).then(
            (html) => {
              try {
                return Boolean(parseGachaggBuild(html, c, url))
              } catch {
                return false
              }
            },
            () => false
          )
        })
      )
    ])
  // a page about each character is not a build of each: some of them are read
  const pages = Object.entries(index ?? {})
  const readable = await Promise.all(
    samplesOf(pages).map(async ([name, url]) => {
      const c = chars.find((o) => o.name === name)
      try {
        return Boolean(c && parseGame8AnyBuild(await getPage(url), c, url, chars))
      } catch {
        return false
      }
    })
  )
  const onGame8 = readable.some(Boolean) ? pages.length : 0
  counting = { id: game.id, chars, pages }
  const codes = [codesA, codesB].filter((c) => c !== null)
  return {
    characters: chars.length,
    samples: chars.slice(0, 8).map(({ name, icon }) => ({ name, icon })),
    tiers: [tierA && 'gacha.gg', tierB && 'Game8', tierC && 'PocketGamer'].filter(
      (s) => typeof s === 'string'
    ),
    builds: [
      ...(ownBuilds.some(Boolean) ? [{ source: 'gacha.gg', characters: null }] : []),
      ...(onGame8 > 0 ? [{ source: 'Game8', characters: onGame8 }] : [])
    ],
    codes: codes.length
      ? new Set(codes.flatMap((c) => c.active.map((a) => a.code.toUpperCase()))).size
      : null,
    guides: [guidesB, guidesA].flatMap((g) => g?.pages.map((p) => p.title) ?? [])
  }
}
