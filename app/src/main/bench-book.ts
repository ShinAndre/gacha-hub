import { benchSource, hasBench, type AnyBench } from '../shared/bench'
import { BenchSchema, FgoBenchSchema } from '../shared/schemas'
import type { Character, GameId } from '../shared/types'
import type { FgoFiles, FgoServant } from './providers/bench/fgo'
import { createAsker, type AskerDeps, type Result } from './ask-source'

/** The game changes them only with a new version. */
const FRESH = 24 * 3_600_000
/** The files hold every character: whoever opens another one soon after does not wait for them again. */
const SHARED = 30 * 60_000

export interface BenchBookDeps extends AskerDeps {
  getLargeText: (url: string) => Promise<string>
  /** the characters of a game, as last read */
  getRoster: (game: GameId) => Promise<Character[] | undefined>
}

/** What the builds of the open character can be tested with. */
export function createBenchBook(deps: BenchBookDeps): {
  getBench: (game: GameId, characterId: string) => Promise<Result<AnyBench>>
  forget: () => void
} {
  const { ask, forget } = createAsker({ ...deps, freshFor: FRESH })
  const files = new Map<GameId, Promise<unknown>>()
  const getFiles = <T extends object>(
    game: GameId,
    names: (keyof T & string)[],
    url: (n: string) => string
  ): Promise<T> => {
    const known = files.get(game)
    if (known) return known as Promise<T>
    const read = Promise.all(
      names.map(async (n) => [n, JSON.parse(await deps.getLargeText(url(n))) as unknown])
    ).then((all) => Object.fromEntries(all) as T)
    files.set(game, read)
    const drop = (): void => {
      if (files.get(game) === read) files.delete(game)
    }
    read.catch(drop)
    setTimeout(drop, SHARED).unref?.()
    return read
  }
  return {
    getBench: async (game, characterId) => {
      if (!hasBench(game)) throw new Error('No build test for this game.')
      // only one of the list: its id becomes the name of a file
      const character = (await deps.getRoster(game))?.find((c) => c.id === characterId)
      if (!character) throw new Error('Unknown character.')
      const source = benchSource(game)
      const key = `${source.id}.${character.id}`
      if (game === 'fgo')
        return ask(source, key, FgoBenchSchema, async () => {
          const { FGO_BENCH_FILES, fgoBench, fgoBenchFile, fgoBenchServant } =
            await import('./providers/bench/fgo')
          const [shared, servant] = await Promise.all([
            getFiles(game, FGO_BENCH_FILES, fgoBenchFile),
            deps.getLargeText(fgoBenchServant(character.id))
          ])
          const data = fgoBench(shared as FgoFiles, JSON.parse(servant) as FgoServant)
          return { url: data.sources[0].url, data }
        })
      return ask(source, key, BenchSchema, async () => {
        const { BENCH_FILES, benchFile, hsrBench } = await import('./providers/bench/hsr')
        const data = hsrBench(await getFiles(game, BENCH_FILES, benchFile), character.id)
        return { url: data.sources[0].url, data }
      })
    },
    forget: () => {
      files.clear()
      forget()
    }
  }
}
