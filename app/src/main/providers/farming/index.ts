import type { FarmingGuide, GuidePage, GuideTopic } from '../../../shared/guides'
import { FarmingGuideSchema } from '../../../shared/schemas'
import type { GameId, SourceState } from '../../../shared/types'
import { fetchText, sourceErrorCode } from '../../http'
import { readPageDate } from '../page-date'
import { parseSourceDate } from '../../../shared/freshness'
import type { Provider } from '../types'
import { readArticle } from './article'

type Entry = [title: string, topic: GuideTopic, address: string]

interface Site {
  name: string
  base: string
  /** box of the article */
  root: string
}

const GAME8: Site = {
  name: 'Game8',
  base: 'https://game8.co/games/',
  root: '.archive-style-wrapper'
}
const TERRA: Site = {
  name: 'Arknights Terra Wiki',
  base: 'https://arknights.wiki.gg/wiki/',
  root: '.mw-parser-output'
}
const BD2_WIKI: Site = {
  name: 'browndust2.wiki',
  base: 'https://browndust2.wiki/',
  root: '.prose-content'
}

/** "This page was last edited on 6 November 2026": only MediaWiki writes the day first. */
function pageDate(html: string): string | undefined {
  const edited = /last edited on (\d{1,2}) ([A-Za-z]+) (\d{4})/.exec(html)
  return edited ? parseSourceDate(`${edited[2]} ${edited[1]}, ${edited[3]}`) : readPageDate(html)
}

/**
 * Reads every page. One that is gone or cannot be read any more stays as a link; when the site does not answer, or none can
 * be read, it throws, so that the saved copy is kept.
 */
export async function readGuide(
  site: Site,
  entries: Entry[],
  getText: (url: string) => Promise<string> = fetchText
): Promise<FarmingGuide> {
  let failure: unknown
  const pages: GuidePage[] = []
  for (const [title, topic, address] of entries) {
    const url = site.base + address
    try {
      const html = await getText(url)
      const sourceUpdated = pageDate(html)
      pages.push({
        title,
        topic,
        url,
        ...(sourceUpdated ? { sourceUpdated } : {}),
        sections: readArticle(site.name, html, site.root)
      })
    } catch (e) {
      const code: SourceState['errorCode'] = sourceErrorCode(e)
      if (code === 'unreachable') throw e
      console.error(`${site.name}: ${url} not read`, e)
      failure = e
      pages.push({ title, topic, url, sections: [] })
    }
  }
  if (pages.every((p) => p.sections.length === 0)) throw failure
  return { source: site.name, pages }
}

function farming(
  id: string,
  game: GameId,
  site: Site,
  sourceUrl: string,
  entries: Entry[]
): Provider<FarmingGuide> {
  return {
    id,
    game,
    kind: 'farming',
    label: `${site.name} (farming)`,
    sourceUrl,
    schema: FarmingGuideSchema,
    fetch: () => readGuide(site, entries)
  }
}

const game8 = (
  game: GameId,
  folder: string,
  entries: [title: string, topic: GuideTopic, page: number][]
): Provider<FarmingGuide> =>
  farming(
    `${game}.farming.game8`,
    game,
    { ...GAME8, base: `${GAME8.base}${folder}/archives/` },
    `${GAME8.base}${folder}`,
    entries.map(([title, topic, page]) => [title, topic, String(page)])
  )

export const hsrFarming = game8('hsr', 'Honkai-Star-Rail', [
  ['How to get Stellar Jades', 'premium', 409454],
  ['What to spend currencies on', 'premium', 410826],
  ['Trailblaze Power', 'resources', 406311],
  ['Credits', 'resources', 409295],
  ['Daily tasks', 'routine', 410567]
])
export const zzzFarming = game8('zzz', 'Zenless-Zone-Zero', [
  ['How to get Polychromes', 'premium', 460057],
  ['What to spend Battery Charge on', 'resources', 462015],
  ['Battery Charge', 'resources', 460262],
  ['Denny', 'resources', 460148],
  ['Daily and weekly errands', 'routine', 460069]
])
export const efFarming = game8('ef', 'Arknights-Endfield', [
  ['How to get Oroberyl', 'premium', 575475],
  ['What to spend currencies on', 'premium', 538463],
  ['Sanity', 'resources', 535826],
  ['T-Creds', 'resources', 580562],
  ['Stock Bills', 'resources', 574428],
  ['Essence', 'resources', 536056],
  ['Dailies', 'routine', 574824]
])
export const spFarming = game8('sp', 'Silver-Palace', [
  ['How to get Reactor Crystals', 'premium', 650491],
  ['Free characters', 'premium', 650948],
  ['Vitality', 'resources', 651247],
  ['Free Time', 'resources', 651353],
  ['Daily and weekly activities', 'routine', 649906]
])
export const cznFarming = game8('czn', 'Chaos-Zero-Nightmare', [
  ['How to get and spend Crystals', 'premium', 560064],
  ['Aether', 'resources', 559632],
  ['Upgrade materials', 'resources', 560785],
  ['Dailies', 'routine', 559691]
])
export const bd2Farming = farming('bd2.farming.wiki', 'bd2', BD2_WIKI, `${BD2_WIKI.base}guides/`, [
  ['How to get Dia', 'premium', 'guides/dia-farming/'],
  ['Gold', 'resources', 'guides/gold-farming/'],
  ['Stamina', 'resources', 'guides/stamina/'],
  ['Items', 'resources', 'guides/item-farming/'],
  ['Leveling', 'resources', 'guides/leveling/'],
  ['What to upgrade first', 'resources', 'guides/upgrade-priority/'],
  ['Daily and weekly checklist', 'routine', 'tools/daily-checklist/']
])
export const akFarming = farming('ak.farming.wiki', 'ak', TERRA, `${TERRA.base}Orundum`, [
  ['How to get Orundum', 'premium', 'Orundum'],
  ['Originite Prime', 'premium', 'Originite_Prime'],
  ['Distinction Certificates', 'premium', 'Distinction_Certificate'],
  ['LMD', 'resources', 'LMD'],
  ['Commendation Certificates', 'resources', 'Commendation_Certificate'],
  ['Base', 'resources', 'Rhodes_Island_Infrastructure_Complex'],
  ['Credits', 'routine', 'Credit'],
  ['Recruitment', 'routine', 'Recruitment']
])
