import type { GameId, SourceKind } from './types'

/** Sources known to the UI even when disabled (a disabled provider emits nothing, but must stay re-enableable). */
export const KNOWN_SOURCES: Partial<
  Record<GameId, { id: string; kind: SourceKind; label: string }[]>
> = {
  hsr: [
    { id: 'hsr.characters', kind: 'characters', label: 'StarRailRes' },
    { id: 'hsr.tier.game8', kind: 'tier', label: 'Game8' },
    { id: 'hsr.tier.beebom', kind: 'tier', label: 'Beebom' },
    { id: 'hsr.buildindex.game8', kind: 'build', label: 'Game8 (build index)' },
    { id: 'hsr.codes.hoyo', kind: 'codes', label: 'hoyo-codes' },
    { id: 'hsr.codes.pocketgamer', kind: 'codes', label: 'PocketGamer' },
    { id: 'hsr.account', kind: 'account', label: 'Mihomo' }
  ],
  zzz: [
    { id: 'zzz.characters', kind: 'characters', label: 'Enka.Network' },
    { id: 'zzz.tier.game8', kind: 'tier', label: 'Game8' },
    { id: 'zzz.tier.pockettactics', kind: 'tier', label: 'Pocket Tactics' }
  ],
  ak: [
    { id: 'ak.characters', kind: 'characters', label: 'ArknightsGamedata' },
    { id: 'ak.tier.pocketgamer', kind: 'tier', label: 'PocketGamer' },
    { id: 'ak.tier.pockettactics', kind: 'tier', label: 'Pocket Tactics' }
  ],
  ef: [
    { id: 'ef.characters', kind: 'characters', label: 'Enka.Network' },
    { id: 'ef.tier.game8', kind: 'tier', label: 'Game8' },
    { id: 'ef.tier.pocketgamer', kind: 'tier', label: 'PocketGamer' }
  ],
  bd2: [
    { id: 'bd2.characters', kind: 'characters', label: 'gacha.gg' },
    { id: 'bd2.tier.pocketgamer', kind: 'tier', label: 'PocketGamer' }
  ],
  sp: [
    { id: 'sp.characters', kind: 'characters', label: 'gacha.gg' },
    { id: 'sp.tier.game8', kind: 'tier', label: 'Game8' },
    { id: 'sp.tier.pocketgamer', kind: 'tier', label: 'PocketGamer' }
  ],
  czn: [
    { id: 'czn.characters', kind: 'characters', label: 'gacha.gg' },
    { id: 'czn.tier.game8', kind: 'tier', label: 'Game8' },
    { id: 'czn.tier.pocketgamer', kind: 'tier', label: 'PocketGamer' }
  ]
}

/** Page that lists every build of a game (also the fallback link when a character build is unavailable). */
export const BUILD_INDEX_URL: Partial<Record<GameId, string>> = {
  hsr: 'https://game8.co/games/Honkai-Star-Rail/archives/633162'
}

/** Tier list the app only links to. */
export const LINKED_TIER_LIST: Partial<Record<GameId, { label: string; url: string }>> = {
  hsr: { label: 'Prydwen', url: 'https://www.prydwen.gg/star-rail/tier-list' }
}
