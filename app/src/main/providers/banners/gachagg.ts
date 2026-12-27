import type * as cheerio from 'cheerio'
import type { Element } from 'domhandler'
import type { Banner, BannerPerson, BannerReport, BannerSkill } from '../../../shared/banners'
import { nameKey } from '../../../shared/names'
import { BannerReportSchema } from '../../../shared/schemas'
import type { GameId } from '../../../shared/types'
import { fetchText } from '../../http'
import { clean, endOfDay } from '../codes-shared'
import { loadPage } from '../load-page'
import { requireWholePage } from '../page-date'
import type { Provider } from '../types'

const SOURCE = 'gacha.gg'
const SITE = 'https://www.gacha.gg'

const day = (text: string | undefined): string | undefined =>
  text === undefined ? undefined : endOfDay(text)?.slice(0, 10)
const DAY = String.raw`(\d{1,2} [A-Za-z]+ \d{4})`
const FROM_TO = new RegExp(`^${DAY} to ${DAY}$`)
const FROM = new RegExp(`^From ${DAY}`)

/** Address of a picture of the site; some are written as the address of a smaller copy, which holds that of the picture. */
function pictureOf(src: string | undefined): string | undefined {
  if (!src) return undefined
  const path = src.startsWith('/_next/image') ? new URL(src, SITE).searchParams.get('url') : src
  return path?.startsWith('/img/') ? SITE + path : undefined
}

/** A banner and the addresses of the pages of who is on it. */
interface Read {
  banner: Banner
  pages: (string | undefined)[]
}

function readBanner($: cheerio.CheerioAPI, li: Element): Read | null {
  const head = $(li).find('h3').first()
  if (head.length === 0) return null
  const marks = head
    .children('span')
    .toArray()
    .map((s) => clean($(s).text()))
  const lines = head
    .nextAll('p')
    .toArray()
    .map((p) => clean($(p).text()))
  const dated = lines.find((l) => FROM_TO.test(l) || FROM.test(l))
  const [, start, end] = (dated && (FROM_TO.exec(dated) ?? FROM.exec(dated))) || []
  const also = head
    .nextAll('p')
    .filter((_, p) => /^Also on rate-up:/.test(clean($(p).text())))
    .find('a')
    .toArray()
    .map((a) => clean($(a).text()))
  // the title is above the days; a line of another kind there would be shown as it is, which does no harm
  const title = lines.find(
    (l) => l !== dated && !/^Also on rate-up:/.test(l) && !/announced/.test(l)
  )
  const faces = $(li).find('a[aria-label][href*="/characters/"]').toArray()
  const people = faces.map((a): BannerPerson => {
    const name = clean($(a).attr('aria-label') ?? '').replace(/^["“](.*)["”]$/, '$1')
    const picture = pictureOf($(a).find('img').attr('src'))
    return { name: newForm(name, faces.length, title), ...(picture ? { picture } : {}) }
  })
  if (people.length === 0 || people.some((p) => !p.name)) return null
  const [first, last] = [day(start), day(end)]
  return {
    pages: faces.map((a) => $(a).attr('href')),
    banner: {
      people,
      ...(title ? { title } : {}),
      ...(first ? { start: first } : {}),
      ...(last ? { end: last } : {}),
      ...(marks.some((m) => /^rerun$/i.test(m)) ? { rerun: true } : {}),
      ...(also.length > 0 ? { also } : {})
    }
  }
}

/**
 * A new form of a character has the name of the old one until its page is written: "Firefly" on the banner "Firefly
 * Afterflare, version 5.0".
 */
function newForm(name: string, others: number, title: string | undefined): string {
  if (others !== 1 || !title?.startsWith(`${name} `)) return name
  const rest = title.slice(name.length + 1).split(',')[0]
  return /^\p{Lu}[\p{L}'’-]+$/u.test(rest) ? `${name} • ${rest}` : name
}

/** The banners that run and those that come, with the addresses of the characters, and the names of the past ones. */
export function parseBanners(html: string): { report: BannerReport; pages: Read['pages'][] } {
  requireWholePage(SOURCE, html)
  const $ = loadPage(html)
  if (!/ banners$/.test(clean($('h1').first().text())))
    throw new Error(`${SOURCE}: this is not a page of banners (layout changed?)`)
  const after = (title: RegExp): cheerio.Cheerio<Element> =>
    $('h2')
      .filter((_, h) => title.test(clean($(h).text())))
      .first()
      .parent()
      .next()
  const reads: Read[] = []
  for (const title of [/^Running now$/, /^Coming next$/]) {
    const items = after(title).children('li').toArray()
    const read = items.map((li) => readBanner($, li)).filter((b) => b !== null)
    // under "Running now" a day is always there: without it the banner would be taken for one to come
    const good = title.source.includes('now') ? read.filter((r) => r.banner.start) : read
    if (good.length < items.length)
      throw new Error(`${SOURCE}: ${items.length - good.length} banners not read (layout changed?)`)
    reads.push(...good)
  }
  const past = after(/^Past banners$/)
    .find('a[href*="/characters/"]')
    .toArray()
    .map((a) => clean($(a).text()))
  const updated = day(
    new RegExp(`Updated ${DAY}`).exec(clean($('h1').first().parent().text()))?.[1]
  )
  return {
    pages: reads.map((r) => r.pages),
    report: {
      source: SOURCE,
      ...(updated ? { sourceUpdated: updated } : {}),
      banners: reads.map((r) => r.banner),
      past: [...new Set(past)],
      announced: []
    }
  }
}

const SKILL_SECTIONS = /(?:^|['’]s )(?:skills|talents|trait|noble phantasm)$/i
/** What is bought with more copies, or serves outside the fights. */
const NO_SKILL = /^(?:Base skill|Resonance Chain|Limit break|Potential \d|Starting card)/i
/** Longer ones are cut: this is a first look, not the page of the character. */
const LONGEST = 1200

/** The abilities on the page of a character. None is no fault: the site writes them when the game shows them. */
export function parseSkills(html: string): BannerSkill[] {
  requireWholePage(SOURCE, html)
  const $ = loadPage(html)
  const skills: BannerSkill[] = []
  let wanted = false
  for (const h of $('h2, h3').toArray()) {
    if (h.tagName === 'h2') {
      const title = $(h).clone()
      title.find('small').remove()
      wanted = SKILL_SECTIONS.test(clean(title.text()))
      continue
    }
    const box = $(h).closest('li, .sp-method > div, .card')
    const name = clean($(h).text())
    if (!wanted || box.length === 0 || !name) continue
    const kind = clean(
      box.find('.sp-kind').first().text() || $(h).nextAll('span').first().text()
    ).replace(/ · CARD_\w+$/, '')
    if (NO_SKILL.test(kind)) continue
    const text = box
      .find('p')
      .filter((_, p) => {
        const c = $(p)
        return (
          !c.is('.sp-kind') &&
          !c
            .parentsUntil(box.get(0) as Element)
            .toArray()
            .some((e) => $(e).is('[hidden], dl'))
        )
      })
      .toArray()
      .map((p) =>
        $(p)
          .text()
          .replace(/[ \t]+/g, ' ')
          .trim()
      )
      .filter((t) => t && !/^(?:Epiphany options|Shown at |This skill has no numbers)/.test(t))
      .join('\n')
    if (!text) continue
    skills.push({
      name,
      ...(kind ? { kind } : {}),
      text: text.length > LONGEST ? `${text.slice(0, LONGEST).trimEnd()}…` : text
    })
  }
  return skills
}

/** The report of a game, with the abilities of the new characters. `slug`: its address on the site. */
export async function readBanners(
  slug: string,
  getText: (url: string) => Promise<string>,
  saved?: BannerReport
): Promise<BannerReport> {
  const { report, pages } = parseBanners(await getText(`${SITE}/${slug}/banners`))
  const before = new Map(
    (saved?.banners ?? []).flatMap((b) => b.people).map((p) => [nameKey(p.name), p.skills])
  )
  const banners: Banner[] = []
  for (const [i, b] of report.banners.entries()) {
    const people: BannerPerson[] = []
    for (const [n, p] of b.people.entries()) {
      const path = pages[i][n]
      // a new form still leads to the page of the old one, and those who come back have a page in the app
      const own = path !== undefined && nameKey(path.split('/').at(-1) ?? '') === nameKey(p.name)
      let skills: BannerSkill[] | undefined
      if (own && !b.rerun && path.startsWith(`/${slug}/characters/`))
        skills = await getText(SITE + path)
          .then(parseSkills)
          .catch((e) => {
            console.warn(`${SOURCE}: abilities of ${p.name} not read`, e)
            return before.get(nameKey(p.name))
          })
      people.push(skills && skills.length > 0 ? { ...p, skills } : p)
    }
    banners.push({ ...b, people })
  }
  return { ...report, banners }
}

export function gachaggBanners(game: GameId, slug: string): Provider<BannerReport> {
  return {
    id: `${game}.banners.gachagg`,
    game,
    kind: 'banners',
    label: SOURCE,
    sourceUrl: `${SITE}/${slug}/banners`,
    schema: BannerReportSchema,
    fetch: async (_known, _note, saved) => readBanners(slug, fetchText, await saved?.())
  }
}
