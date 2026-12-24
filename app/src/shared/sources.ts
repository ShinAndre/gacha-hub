import { costsSource } from './costs'
import { SKILLS_YOUTUBE } from './skills-label'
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
    { id: 'hsr.farming.game8', kind: 'farming', label: 'Game8 (farming)' },
    { id: 'hsr.skills.hoyowiki', kind: 'skills', label: 'HoYoWiki' },
    costsSource('hsr'),
    { id: 'hsr.account', kind: 'account', label: 'Mihomo' }
  ],
  zzz: [
    { id: 'zzz.characters', kind: 'characters', label: 'Enka.Network' },
    { id: 'zzz.tier.game8', kind: 'tier', label: 'Game8' },
    { id: 'zzz.tier.pockettactics', kind: 'tier', label: 'Pocket Tactics' },
    { id: 'zzz.buildindex.game8', kind: 'build', label: 'Game8 (build index)' },
    { id: 'zzz.codes.hoyo', kind: 'codes', label: 'hoyo-codes' },
    { id: 'zzz.codes.game8', kind: 'codes', label: 'Game8' },
    { id: 'zzz.farming.game8', kind: 'farming', label: 'Game8 (farming)' },
    { id: 'zzz.skills.hoyowiki', kind: 'skills', label: 'HoYoWiki' },
    costsSource('zzz')
  ],
  ak: [
    { id: 'ak.characters', kind: 'characters', label: 'ArknightsGamedata' },
    { id: 'ak.tier.pocketgamer', kind: 'tier', label: 'PocketGamer' },
    { id: 'ak.tier.pockettactics', kind: 'tier', label: 'Pocket Tactics' },
    { id: 'ak.buildindex.rhodes', kind: 'build', label: 'Rhodes Field Guide (build index)' },
    { id: 'ak.codes.gachagg', kind: 'codes', label: 'gacha.gg' },
    { id: 'ak.farming.wiki', kind: 'farming', label: 'Arknights Terra Wiki (farming)' },
    { id: 'ak.materials.penguin', kind: 'materials', label: 'Penguin Statistics' },
    { id: 'ak.stages', kind: 'stages', label: 'ArknightsGamedata (stages)' },
    { id: 'ak.squads', kind: 'squads', label: 'PRTS Copilot (squads)' },
    { id: 'ak.skills.youtube', kind: 'skills', label: SKILLS_YOUTUBE },
    costsSource('ak')
  ],
  ef: [
    { id: 'ef.characters', kind: 'characters', label: 'Enka.Network' },
    { id: 'ef.tier.game8', kind: 'tier', label: 'Game8' },
    { id: 'ef.tier.pocketgamer', kind: 'tier', label: 'PocketGamer' },
    { id: 'ef.buildindex.game8', kind: 'build', label: 'Game8 (build index)' },
    { id: 'ef.codes.game8', kind: 'codes', label: 'Game8' },
    { id: 'ef.codes.gachagg', kind: 'codes', label: 'gacha.gg' },
    { id: 'ef.farming.game8', kind: 'farming', label: 'Game8 (farming)' },
    { id: 'ef.skills.youtube', kind: 'skills', label: SKILLS_YOUTUBE },
    costsSource('ef')
  ],
  bd2: [
    { id: 'bd2.characters', kind: 'characters', label: 'gacha.gg' },
    { id: 'bd2.tier.pocketgamer', kind: 'tier', label: 'PocketGamer' },
    { id: 'bd2.buildindex.dotgg', kind: 'build', label: 'dotGG (build index)' },
    { id: 'bd2.codes.gachagg', kind: 'codes', label: 'gacha.gg' },
    { id: 'bd2.codes.wiki', kind: 'codes', label: 'browndust2.wiki' },
    { id: 'bd2.farming.wiki', kind: 'farming', label: 'browndust2.wiki (farming)' },
    { id: 'bd2.skills.youtube', kind: 'skills', label: SKILLS_YOUTUBE },
    costsSource('bd2')
  ],
  sp: [
    { id: 'sp.characters', kind: 'characters', label: 'gacha.gg' },
    { id: 'sp.tier.game8', kind: 'tier', label: 'Game8' },
    { id: 'sp.tier.pocketgamer', kind: 'tier', label: 'PocketGamer' },
    { id: 'sp.buildindex.game8', kind: 'build', label: 'Game8 (build index)' },
    { id: 'sp.codes.pockettactics', kind: 'codes', label: 'Pocket Tactics' },
    { id: 'sp.codes.gachagg', kind: 'codes', label: 'gacha.gg' },
    { id: 'sp.farming.game8', kind: 'farming', label: 'Game8 (farming)' },
    { id: 'sp.skills.youtube', kind: 'skills', label: SKILLS_YOUTUBE },
    costsSource('sp')
  ],
  czn: [
    { id: 'czn.characters', kind: 'characters', label: 'gacha.gg' },
    { id: 'czn.tier.game8', kind: 'tier', label: 'Game8' },
    { id: 'czn.tier.pocketgamer', kind: 'tier', label: 'PocketGamer' },
    { id: 'czn.buildindex.game8', kind: 'build', label: 'Game8 (build index)' },
    { id: 'czn.codes.game8', kind: 'codes', label: 'Game8' },
    { id: 'czn.codes.pocketgamer', kind: 'codes', label: 'PocketGamer' },
    { id: 'czn.farming.game8', kind: 'farming', label: 'Game8 (farming)' },
    { id: 'czn.skills.youtube', kind: 'skills', label: SKILLS_YOUTUBE },
    costsSource('czn')
  ]
}

/**
 * Where the builds of a game come from. `index`: provider of the list of their pages; `url`: the page with every build,
 * also the link shown when the build of a character is unavailable.
 */
export const BUILD_SOURCES: Record<GameId, { index: string; label: string; url: string }> = {
  hsr: {
    index: 'hsr.buildindex.game8',
    label: 'Game8',
    url: 'https://game8.co/games/Honkai-Star-Rail/archives/633162'
  },
  zzz: {
    index: 'zzz.buildindex.game8',
    label: 'Game8',
    url: 'https://game8.co/games/Zenless-Zone-Zero/archives/435685'
  },
  ak: {
    index: 'ak.buildindex.rhodes',
    label: 'Rhodes Field Guide',
    url: 'https://arknightsguide.com/'
  },
  ef: {
    index: 'ef.buildindex.game8',
    label: 'Game8',
    url: 'https://game8.co/games/Arknights-Endfield/archives/522751'
  },
  bd2: {
    index: 'bd2.buildindex.dotgg',
    label: 'dotGG',
    url: 'https://dotgg.gg/brown-dust-2/all-character-guides/'
  },
  sp: {
    index: 'sp.buildindex.game8',
    label: 'Game8',
    url: 'https://game8.co/games/Silver-Palace/archives/651619'
  },
  czn: {
    index: 'czn.buildindex.game8',
    label: 'Game8',
    url: 'https://game8.co/games/Chaos-Zero-Nightmare/archives/558105'
  }
}

/** Tier list the app only links to. */
export const LINKED_TIER_LIST: Partial<Record<GameId, { label: string; url: string }>> = {
  hsr: { label: 'Prydwen', url: 'https://www.prydwen.gg/star-rail/tier-list' }
}
