import type { FarmingGuide, GuideSection } from '../../../shared/guides'
import { FarmingGuideSchema } from '../../../shared/schemas'
import { spaced } from '../added'
import { readGuide } from '../farming'
import { fetchText } from '../../http'
import type { Provider } from '../types'

const BASE = 'https://www.gacha.gg/limbus-company/'

/** Bare names, or numbers whose table the page draws with styles: they say nothing here. */
const NAMES_ONLY = new Set(['Theme packs', 'Events'])
export function worthReading(sections: GuideSection[]): GuideSection[] {
  let above = ''
  return sections.flatMap((s) => {
    if (s.level === 2) above = s.title
    // each effect three times, one for each level, without saying which
    if (NAMES_ONLY.has(s.title) || (above === 'Grace of Stars' && s.level > 2)) return []
    const list = s.list?.filter((line) => !/^Sanity gained: \+\d+$/.test(line))
    return [{ ...s, list: list?.length ? list : undefined }]
  })
}

export const lcFarming: Provider<FarmingGuide> = {
  id: 'lc.farming.gachagg',
  game: 'lc',
  kind: 'farming',
  label: 'gacha.gg (guides)',
  sourceUrl: `${BASE}modes`,
  schema: FarmingGuideSchema,
  fetch: async () => {
    const guide = await readGuide(
      { name: 'gacha.gg', base: BASE, root: 'main article' },
      [
        ['Who to start with', 'premium', 'reroll'],
        ['How battles work', 'resources', 'mechanics'],
        ['Game modes: Mirror Dungeon, Luxcavation and Railway', 'routine', 'modes']
      ],
      async (url) => spaced(await fetchText(url))
    )
    return {
      ...guide,
      pages: guide.pages.map((p) => ({ ...p, sections: worthReading(p.sections) }))
    }
  }
}
