import type { FarmingGuide } from '../../../shared/guides'
import { FarmingGuideSchema } from '../../../shared/schemas'
import { spaced } from '../added'
import { readGuide } from '../farming'
import { fetchText } from '../../http'
import { loadPage } from '../load-page'
import { clean } from '../tier-label'
import type { Provider } from '../types'
import { OUTERPEDIA } from './data'

const BASE = `${OUTERPEDIA}/guides/general-guides/`

/**
 * The guides of Outerpedia draw their titles with styles: a number and a name beside it. Here they become headings, and
 * the boxes under them lines of a list, so that they are read like any other article.
 */
export function withHeadings(html: string, title: string): string {
  const $ = loadPage(html)
  const article = $('main article').first()
  const line = (words: string): string => $('<i>').text(words).html() ?? ''
  article.find('span').each((_, number) => {
    const next = number.nextSibling
    if (!/^\d$/.test($(number).text()) || number.previousSibling || next?.type !== 'tag') return
    const name = next.tagName === 'div' ? $(next).children().first() : $(next)
    const words = line(clean(name.text()))
    name.remove()
    const row = $(number).parent()
    $(number).remove()
    row.before(`<h2>${words}</h2>`)
    if (!clean(row.text())) row.remove()
  })
  article.find(':is(h2, h3) span').after(' ')
  // "480 Stamina/day (16/run)" between the name of a stage and what it gives
  article.find('div > span + div').each((_, about) => {
    const box = $(about).parent()
    const [name, cost, gives] = box.children().toArray()
    if (box.children().length !== 3 || gives !== about) return
    const [what, how] = [cost, gives].map((e) => clean($(e).text()))
    if (name.tagName === 'h2') {
      $(cost).replaceWith(`<p>${line(what)}</p>`)
      if ($(gives).find('p, ul').length === 0) $(gives).replaceWith(`<p>${line(how)}</p>`)
    } else if (name.tagName === 'div') {
      const called = $(name)
        .children()
        .toArray()
        .map((e) => clean($(e).text()))
      box.replaceWith(`<ul><li>${line(`${called.join(' ')}: ${what}. ${how}`)}</li></ul>`)
    }
  })
  article.find('td').each((_, cell) => {
    // the face of a hero has the name written beside it
    $(cell).find('a img').remove()
    $(cell).find('a').slice(0, -1).after(', ')
  })
  // the links to the other guides have a heading in any case
  const headings = article.find('h2, h3').filter((_, h) => !/^Related/.test(clean($(h).text())))
  if (headings.length === 0) article.prepend(`<h2>${line(title)}</h2>`)
  return $.html()
}

type Entry = Parameters<typeof readGuide>[1][number]
const PAGES: Entry[] = [
  ['How to get Ether', 'premium', 'ether-income'],
  ['Free heroes', 'premium', 'free-heroes-start-banner'],
  ['Banners and Mileage', 'premium', 'banner-mileage'],
  ['Premium and Limited heroes to raise first', 'premium', 'premium-limited'],
  ['Skill Manuals of each week and month', 'resources', 'timegate-resource'],
  ['What to buy in the Guild Shop', 'resources', 'shop-purchase-priorities'],
  ['Heroes to Core Fuse first', 'resources', 'core-fusion'],
  ['What to spend Stamina on each day', 'routine', 'daily-stamina'],
  ['Questions of a new player', 'routine', 'beginner-faq'],
  ['Where each game mode opens', 'routine', 'unlock-content']
]

export const opFarming: Provider<FarmingGuide> = {
  id: 'op.farming.outerpedia',
  game: 'op',
  kind: 'farming',
  label: 'Outerpedia (farming)',
  sourceUrl: `${OUTERPEDIA}/guides/general-guides`,
  schema: FarmingGuideSchema,
  fetch: () =>
    readGuide({ name: 'Outerpedia', base: BASE, root: 'main article' }, PAGES, async (url) =>
      spaced(withHeadings(await fetchText(url), PAGES.find((p) => url.endsWith(p[2]))?.[0] ?? ''))
    )
}
