import type { Costs } from '../../../shared/costs'
import { loadPage } from '../load-page'
import { clean } from '../tier-label'
import { costPart, toCount } from './tables'

/** Kaption has the costs, from the files of the game, of characters the other sites do not have yet. */
export function kaptionPage(game: 'zzz' | 'ef', name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/&/g, 'and')
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
  return `https://kaption.one/characters/${game === 'zzz' ? 'zenless-zone-zero' : 'arknights-endfield'}/${slug}/`
}

/** "Materials" on the page of a character: a list for the promotions and one for every skill. */
export function parseKaption(html: string): Costs['parts'] {
  const $ = loadPage(html)
  const lists = { Promotions: 'Ascension, to max level', 'Every skill': 'All skills to max' }
  return Object.entries(lists).map(([name, title]) => {
    const items = $('#materials h3')
      .filter((_, h) => clean($(h).text()) === title)
      .first()
      .next('ul')
      .find('li')
      .toArray()
      .map((li) => {
        const words = $(li)
          .find('span')
          .toArray()
          .filter((s) => $(s).children().length === 0 && $(s).attr('aria-hidden') !== 'true')
          .map((s) => clean($(s).text()))
          .filter(Boolean)
        const count = words.find((w) => /^×\s*[\d,]+$/.test(w))
        const thing = words.find((w) => w !== count)
        if (!count || !thing || words.length !== 2)
          throw new Error('Kaption: materials that cannot be read (layout changed?)')
        return { name: thing, count: toCount(count.replace(/^×\s*/, '')) }
      })
    if (items.length === 0) throw new Error(`Kaption: no "${title}" (layout changed?)`)
    return costPart(name, items)
  })
}
