import type { z } from 'zod'
import type { GameId, SourceKind } from '../../shared/types'
import type { KnownNames } from './known-names'
import type { AcceptNote } from './tier-label'

export interface Provider<T> {
  id: string
  game: GameId
  kind: SourceKind
  label: string
  sourceUrl: string
  schema: z.ZodType<T>
  /**
   * For tier lists. `known`: names of the saved roster of the game, missing until there is one.
   * `acceptNote`: see AcceptNote.
   * `saved`: the data of the last time, for a source that puts together more than one page.
   */
  fetch(
    known?: KnownNames,
    acceptNote?: AcceptNote,
    saved?: () => Promise<T | undefined>
  ): Promise<T>
}
