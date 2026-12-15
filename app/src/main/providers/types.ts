import type { z } from 'zod'
import type { GameId, SourceKind } from '../../shared/types'

export interface Provider<T> {
  id: string
  game: GameId
  kind: SourceKind
  label: string
  sourceUrl: string
  schema: z.ZodType<T>
  fetch(): Promise<T>
}
