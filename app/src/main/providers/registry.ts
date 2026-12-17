import type { GameId } from '../../shared/types'
import type { Provider } from './types'
import { hsrCharacters } from './hsr/characters'
import { hsrTierGame8 } from './hsr/tier-game8'
import { hsrTierBeebom } from './hsr/tier-beebom'
import { hsrBuildIndexGame8 } from './hsr/build-game8'
import { hsrCodesHoyo } from './hsr/codes-hoyo'
import { hsrCodesPocketgamer } from './hsr/codes-pocketgamer'

export function providersFor(game: GameId): Provider<unknown>[] {
  return game === 'hsr' ? [
        hsrCharacters as Provider<unknown>,
        hsrTierGame8 as Provider<unknown>,
        hsrTierBeebom as Provider<unknown>,
        hsrBuildIndexGame8 as Provider<unknown>,
        hsrCodesHoyo as Provider<unknown>,
        hsrCodesPocketgamer as Provider<unknown>
      ] : []
}
