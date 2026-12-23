import type { z } from 'zod'
import type { GameId, SourceKind } from '../../shared/types'
import type { KnownNames } from './known-names'

export interface Provider<T> {
  id: string
  game: GameId
  kind: SourceKind
  label: string
  sourceUrl: string
  schema: z.ZodType<T>
  /**
   * For tier lists. `known`: names of the saved roster of the game, missing until there is one. `lenient`: the saved
   * list is outdated, so a row that may be a note is skipped even if it names a known character that no tier has.
   */
  fetch(known?: KnownNames, lenient?: boolean): Promise<T>
}
