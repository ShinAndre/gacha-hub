import type { Costs } from '../shared/costs'
import { costsSource } from '../shared/costs'
import { CostsSchema } from '../shared/schemas'
import type { Character, GameId } from '../shared/types'
import { createAsker, type AskerDeps, type Result } from './ask-source'

/** They change only when the game does: a copy more recent than this is not asked for again. */
const FRESH = 24 * 3_600_000
/** The characters of a game share pages: each is asked for once in this time. */
const SHARED = 5 * 60_000

export interface CostsBookDeps extends AskerDeps {
  getText: (url: string) => Promise<string>
  getLargeText: (url: string) => Promise<string>
  /** the characters of a game, as last read */
  getRoster: (game: GameId) => Promise<Character[] | undefined>
  getBuildIndex: (game: GameId) => Promise<Record<string, string> | undefined>
}

/** What it takes to max the open character. */
export function createCostsBook(deps: CostsBookDeps): {
  getCosts: (game: GameId, characterId: string) => Promise<Result<Costs>>
  forget: () => void
} {
  const { ask, forget } = createAsker({ ...deps, freshFor: FRESH })
  const pages = new Map<string, Promise<string>>()
  const getText = (url: string): Promise<string> => {
    const known = pages.get(url)
    if (known) return known
    const page = deps.getText(url)
    pages.set(url, page)
    const drop = (): void => {
      if (pages.get(url) === page) pages.delete(url)
    }
    page.catch(drop)
    setTimeout(drop, SHARED).unref?.()
    return page
  }
  return {
    getCosts: async (game, characterId) => {
      const characters = (await deps.getRoster(game)) ?? []
      // only one of the list: its id becomes the name of a file and part of an address
      const character = characters.find((c) => c.id === characterId)
      if (!character) throw new Error('Unknown character.')
      const source = costsSource(game)
      return ask(source, `${source.id}.${character.id}`, CostsSchema, async () => {
        const { costsOf } = await import('./providers/costs')
        const data = await costsOf(character, {
          characters,
          getText,
          getLargeText: deps.getLargeText,
          buildIndex: () => deps.getBuildIndex(game)
        })
        return { url: data.sources[0].url, data }
      })
    },
    forget: () => {
      pages.clear()
      forget()
    }
  }
}
