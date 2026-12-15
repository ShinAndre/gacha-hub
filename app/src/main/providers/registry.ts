import type { GameId } from '../../shared/types'
import type { Provider } from './types'
import { hsrCharacters } from './hsr/characters'
import { hsrTierPrydwen } from './hsr/tier-prydwen'

export function providersFor(game: GameId): Provider<unknown>[] {
  return game === 'hsr' ? [hsrCharacters as Provider<unknown>, hsrTierPrydwen as Provider<unknown>] : []
}
