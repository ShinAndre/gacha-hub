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
  /** `known`: names of the saved roster of the game, for tier lists; missing until there is one */
  fetch(known?: KnownNames): Promise<T>
}
