import type { FarmingGuide, GuidePage, GuideTopic } from '../../../shared/guides'
import { FarmingGuideSchema } from '../../../shared/schemas'
import type { GameId, SourceState } from '../../../shared/types'
import { fetchText, sourceErrorCode } from '../../http'
import { readPageDate } from '../page-date'
import { parseSourceDate } from '../../../shared/freshness'
import type { Provider } from '../types'
import { readArticle } from './article'

type Entry = [title: string, topic: GuideTopic, address: string, picture?: string]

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
  for (const [title, topic, address, picture] of entries) {
    const url = site.base + address
    const about = { title, topic, url, ...(picture ? { picture } : {}) }
    try {
      const html = await getText(url)
      const sourceUpdated = pageDate(html)
      pages.push({
        ...about,
        ...(sourceUpdated ? { sourceUpdated } : {}),
        sections: readArticle(site.name, html, site.root)
      })
    } catch (e) {
      const code: SourceState['errorCode'] = sourceErrorCode(e)
      if (code === 'unreachable') throw e
      console.error(`${site.name}: ${url} not read`, e)
      failure = e
      pages.push({ ...about, sections: [] })
    }
  }
  if (pages.every((p) => p.sections.length === 0)) throw failure
  return { source: site.name, pages }
}

// Pictures of the currencies. Game8 does not let its own be downloaded (isBlockedImage): where no other source has them the
// app draws a sign instead.
const starRailItem = (id: number): string =>
  `https://raw.githubusercontent.com/Mar-7th/StarRailRes/master/icon/item/${id}.png`
const endfieldItem = (name: string): string => `https://endfield.wiki.gg/images/${name}_icon.png`
const arknightsItem = (id: string): string =>
  `https://raw.githubusercontent.com/yuanyan3060/ArknightsGameResource/main/item/${id}.png`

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
  entries: [title: string, topic: GuideTopic, page: number, picture?: string][]
): Provider<FarmingGuide> =>
  farming(
    `${game}.farming.game8`,
    game,
    { ...GAME8, base: `${GAME8.base}${folder}/archives/` },
    `${GAME8.base}${folder}`,
    entries.map(([title, topic, page, picture]) => [title, topic, String(page), picture])
  )

export const hsrFarming = game8('hsr', 'Honkai-Star-Rail', [
  ['How to get Stellar Jades', 'premium', 409454, starRailItem(900001)],
  ['What to spend currencies on', 'premium', 410826, starRailItem(101)],
  ['Trailblaze Power', 'resources', 406311, starRailItem(11)],
  ['Credits', 'resources', 409295, starRailItem(2)],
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
  ['How to get Oroberyl', 'premium', 575475, endfieldItem('Oroberyl')],
  ['What to spend currencies on', 'premium', 538463, endfieldItem('Origeometry')],
  ['Sanity', 'resources', 535826, endfieldItem('Sanity')],
  ['T-Creds', 'resources', 580562, endfieldItem('T-Creds')],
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
export const wwFarming = game8('ww', 'Wuthering-Waves', [
  ['How to get Astrites', 'premium', 454235],
  ['What to spend currencies on', 'premium', 454385],
  ['Free characters', 'premium', 452816],
  ['Waveplates', 'resources', 456214],
  ['Shell Credits', 'resources', 457455],
  ['Echoes', 'resources', 454120],
  ['Daily quests', 'routine', 453489],
  ['Weekly activities', 'routine', 605757]
])
export const akFarming = farming('ak.farming.wiki', 'ak', TERRA, `${TERRA.base}Orundum`, [
  ['How to get Orundum', 'premium', 'Orundum', arknightsItem('DIAMOND_SHD')],
  ['Originite Prime', 'premium', 'Originite_Prime', arknightsItem('DIAMOND')],
  ['Distinction Certificates', 'premium', 'Distinction_Certificate', arknightsItem('HGG_SHD')],
  ['LMD', 'resources', 'LMD', arknightsItem('GOLD')],
  ['Commendation Certificates', 'resources', 'Commendation_Certificate', arknightsItem('LGG_SHD')],
  ['Base', 'resources', 'Rhodes_Island_Infrastructure_Complex'],
  ['Credits', 'routine', 'Credit', arknightsItem('SOCIAL_PT')],
  ['Recruitment', 'routine', 'Recruitment', arknightsItem('TKT_RECRUIT')]
])
