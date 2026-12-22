import type { GameId } from './types'
import { HSR_ALIASES } from './names'

export interface GameInfo {
  /** normalised name as a source writes it -> normalised name of the character */
  aliases: Record<string, string>
  /** source -> tier -> level on the scale shared by the sources of the game; higher = better */
  scales: Record<string, Record<string, number>>
  features: { builds: boolean; codes: boolean; account: boolean }
}

const TIERS_ONLY = { builds: false, codes: false, account: false }

/** What differs from game to game, apart from its sources (providers/registry.ts). */
export const GAME_DATA: Record<GameId, GameInfo> = {
  hsr: {
    aliases: HSR_ALIASES,
    // Game8 and Beebom share SS/S/A/B/C; Game8 adds S+, Beebom adds D.
    scales: {
      Game8: { SS: 6, 'S+': 5, S: 4, A: 3, B: 2, C: 1 },
      Beebom: { SS: 6, S: 4, A: 3, B: 2, C: 1, D: 0 }
    },
    features: { builds: true, codes: true, account: true }
  },
  zzz: { aliases: {}, scales: {}, features: TIERS_ONLY },
  ak: { aliases: {}, scales: {}, features: TIERS_ONLY },
  ef: { aliases: {}, scales: {}, features: TIERS_ONLY },
  bd2: { aliases: {}, scales: {}, features: TIERS_ONLY },
  sp: { aliases: {}, scales: {}, features: TIERS_ONLY },
  czn: { aliases: {}, scales: {}, features: TIERS_ONLY }
}
