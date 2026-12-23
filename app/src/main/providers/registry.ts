import type { GameId } from '../../shared/types'
import type { Provider } from './types'
import { hsrCharacters } from './hsr/characters'
import { hsrTierGame8 } from './hsr/tier-game8'
import { hsrTierBeebom } from './hsr/tier-beebom'
import { hsrBuildIndexGame8 } from './hsr/build-game8'
import { hsrCodesHoyo } from './hsr/codes-hoyo'
import { hsrCodesPocketgamer } from './hsr/codes-pocketgamer'
import { zzzCharacters } from './zzz/characters'
import { zzzTierGame8 } from './zzz/tier-game8'
import { zzzTierPocketTactics } from './zzz/tier-pockettactics'
import { akCharacters } from './ak/characters'
import { akTierPocketgamer } from './ak/tier-pocketgamer'
import { akTierPocketTactics } from './ak/tier-pockettactics'
import { efCharacters } from './ef/characters'
import { efTierGame8 } from './ef/tier-game8'
import { efTierPocketgamer } from './ef/tier-pocketgamer'

const PROVIDERS: Partial<Record<GameId, unknown[]>> = {
  hsr: [hsrCharacters, hsrTierGame8, hsrTierBeebom, hsrBuildIndexGame8, hsrCodesHoyo, hsrCodesPocketgamer],
  zzz: [zzzCharacters, zzzTierGame8, zzzTierPocketTactics],
  ak: [akCharacters, akTierPocketgamer, akTierPocketTactics],
  ef: [efCharacters, efTierGame8, efTierPocketgamer]
}

export function providersFor(game: GameId): Provider<unknown>[] {
  return (PROVIDERS[game] ?? []) as Provider<unknown>[]
}
