import { slugOf } from '../../../shared/added-id'
import { nameKey } from '../../../shared/names'
import type { AddedGameId, Character } from '../../../shared/types'
import { loadPage } from '../load-page'
import { getPage } from './pages'

/** Whole figure of each character, by the key of the name. */
export type Figures = Map<string, string>

/** With fewer the page changed. */
const MIN_FIGURES = 50
const OUTERPEDIA = 'https://outerpedia.com/characters'
const OUTERPEDIA_FULL = 'https://img.outerpedia.com/images/characters/full/IMG_'

/** The list of Outerpedia: the small picture of each character has the number its whole figure is called by. */
export function parseOuterpedia(html: string): Figures {
  const $ = loadPage(html)
  const figures: Figures = new Map()
  $('a[href*="/characters/"] img[src*="/portrait/CT_"]').each((_, img) => {
    const number = /\/CT_(\d+)\.\w+$/.exec($(img).attr('src') ?? '')?.[1]
    // not the text of the picture: "Demiurge Astei" is just "Astei" there, like the other one
    const page = $(img).closest('a').attr('href')?.split('/').at(-1)
    if (number && page) figures.set(nameKey(page), `${OUTERPEDIA_FULL}${number}.webp`)
  })
  if (figures.size < MIN_FIGURES)
    throw new Error(`Outerpedia: ${figures.size} characters (format changed?)`)
  return figures
}

/** Games gacha.gg has only the faces of, for all or most characters: slug, where the figures are. */
const ELSEWHERE: Record<string, { url: string; at: string; parse: (html: string) => Figures }> = {
  outerplane: { url: OUTERPEDIA, at: OUTERPEDIA_FULL, parse: parseOuterpedia }
}

/** Figures of another site, for the games that need them. Those of the saved roster when it does not answer. */
export async function figuresElsewhere(
  game: AddedGameId,
  saved?: () => Promise<Character[] | undefined>
): Promise<Figures> {
  const source = ELSEWHERE[slugOf(game)]
  if (!source) return new Map()
  try {
    return source.parse(await getPage(source.url))
  } catch (e) {
    console.error(`${game}: whole figures not read, the saved ones stay`, e)
    const before = (await saved?.()) ?? []
    return new Map(
      before.filter((c) => c.art.startsWith(source.at)).map((c) => [nameKey(c.name), c.art])
    )
  }
}
