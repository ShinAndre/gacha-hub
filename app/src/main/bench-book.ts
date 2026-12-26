import { benchSource, hasBench, type Bench } from '../shared/bench'
import { BenchSchema } from '../shared/schemas'
import type { Character, GameId } from '../shared/types'
import { createAsker, type AskerDeps, type Result } from './ask-source'
import type { BenchFiles } from './providers/bench/hsr'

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
  getBench: (game: GameId, characterId: string) => Promise<Result<Bench>>
  forget: () => void
} {
  const { ask, forget } = createAsker({ ...deps, freshFor: FRESH })
  let files: Promise<BenchFiles> | null = null
  const getFiles = (
    names: (keyof BenchFiles)[],
    url: (n: string) => string
  ): Promise<BenchFiles> => {
    if (files) return files
    const read = Promise.all(
      names.map(async (n) => [n, JSON.parse(await deps.getLargeText(url(n))) as unknown])
    ).then((all) => Object.fromEntries(all) as BenchFiles)
    files = read
    const drop = (): void => {
      if (files === read) files = null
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
      return ask(source, `${source.id}.${character.id}`, BenchSchema, async () => {
        const { BENCH_FILES, benchFile, hsrBench } = await import('./providers/bench/hsr')
        const data = hsrBench(await getFiles(BENCH_FILES, benchFile), character.id)
        return { url: data.sources[0].url, data }
      })
    },
    forget: () => {
      files = null
      forget()
    }
  }
}
