import type { GameId, SourceKind } from './types'

/** Sources known to the UI even when disabled (a disabled provider emits nothing, but must stay re-enableable). */
export const KNOWN_SOURCES: Partial<Record<GameId, { id: string; kind: SourceKind; label: string }[]>> = {
  hsr: [
    { id: 'hsr.characters', kind: 'characters', label: 'StarRailRes' },
    { id: 'hsr.tier.game8', kind: 'tier', label: 'Game8' },
    { id: 'hsr.tier.beebom', kind: 'tier', label: 'Beebom' },
    { id: 'hsr.buildindex.game8', kind: 'build', label: 'Game8 (indice build)' },
    { id: 'hsr.codes.hoyo', kind: 'codes', label: 'hoyo-codes' },
    { id: 'hsr.codes.pocketgamer', kind: 'codes', label: 'PocketGamer' },
    { id: 'hsr.account', kind: 'account', label: 'Mihomo' }
  ]
}
