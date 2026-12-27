import { benchSource } from './bench'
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
    { id: 'hsr.tier.calculated', kind: 'tier', label: 'Gacha Hub (experimental)' },
    { id: 'hsr.buildindex.game8', kind: 'build', label: 'Game8 (build index)' },
    { id: 'hsr.codes.hoyo', kind: 'codes', label: 'hoyo-codes' },
    { id: 'hsr.codes.pocketgamer', kind: 'codes', label: 'PocketGamer' },
    { id: 'hsr.banners.gachagg', kind: 'banners', label: 'gacha.gg' },
    { id: 'hsr.banners.hoyolab', kind: 'banners', label: 'HoYoLAB' },
    { id: 'hsr.banners.game8', kind: 'banners', label: 'Game8' },
    { id: 'hsr.farming.game8', kind: 'farming', label: 'Game8 (farming)' },
    { id: 'hsr.skills.hoyowiki', kind: 'skills', label: 'HoYoWiki' },
    costsSource('hsr'),
    benchSource('hsr'),
    { id: 'hsr.account', kind: 'account', label: 'Mihomo' }
  ],
  zzz: [
    { id: 'zzz.characters', kind: 'characters', label: 'Enka.Network' },
    { id: 'zzz.tier.game8', kind: 'tier', label: 'Game8' },
    { id: 'zzz.tier.pockettactics', kind: 'tier', label: 'Pocket Tactics' },
    { id: 'zzz.tier.calculated', kind: 'tier', label: 'Gacha Hub (experimental)' },
    { id: 'zzz.buildindex.game8', kind: 'build', label: 'Game8 (build index)' },
    { id: 'zzz.codes.hoyo', kind: 'codes', label: 'hoyo-codes' },
    { id: 'zzz.codes.game8', kind: 'codes', label: 'Game8' },
    { id: 'zzz.banners.gachagg', kind: 'banners', label: 'gacha.gg' },
    { id: 'zzz.banners.hoyolab', kind: 'banners', label: 'HoYoLAB' },
    { id: 'zzz.banners.game8', kind: 'banners', label: 'Game8' },
    { id: 'zzz.farming.game8', kind: 'farming', label: 'Game8 (farming)' },
    { id: 'zzz.skills.hoyowiki', kind: 'skills', label: 'HoYoWiki' },
    costsSource('zzz')
  ],
  ak: [
    { id: 'ak.characters', kind: 'characters', label: 'ArknightsGamedata' },
    { id: 'ak.tier.pocketgamer', kind: 'tier', label: 'PocketGamer' },
    { id: 'ak.tier.pockettactics', kind: 'tier', label: 'Pocket Tactics' },
    { id: 'ak.tier.calculated', kind: 'tier', label: 'Gacha Hub (experimental)' },
    { id: 'ak.buildindex.rhodes', kind: 'build', label: 'Rhodes Field Guide (build index)' },
    { id: 'ak.codes.gachagg', kind: 'codes', label: 'gacha.gg' },
    { id: 'ak.banners.gachagg', kind: 'banners', label: 'gacha.gg' },
    { id: 'ak.farming.wiki', kind: 'farming', label: 'Arknights Terra Wiki (farming)' },
    { id: 'ak.materials.penguin', kind: 'materials', label: 'Penguin Statistics' },
    { id: 'ak.stages', kind: 'stages', label: 'ArknightsGamedata (stages)' },
    { id: 'ak.squads', kind: 'squads', label: 'PRTS Copilot (squads)' },
    { id: 'ak.videos', kind: 'videos', label: 'KyoStinV and Eckogen (video guides)' },
    { id: 'ak.skills.youtube', kind: 'skills', label: SKILLS_YOUTUBE },
    costsSource('ak')
  ],
  ef: [
    { id: 'ef.characters', kind: 'characters', label: 'Enka.Network' },
    { id: 'ef.tier.game8', kind: 'tier', label: 'Game8' },
    { id: 'ef.tier.pocketgamer', kind: 'tier', label: 'PocketGamer' },
    { id: 'ef.tier.calculated', kind: 'tier', label: 'Gacha Hub (experimental)' },
    { id: 'ef.buildindex.game8', kind: 'build', label: 'Game8 (build index)' },
    { id: 'ef.codes.game8', kind: 'codes', label: 'Game8' },
    { id: 'ef.codes.gachagg', kind: 'codes', label: 'gacha.gg' },
    { id: 'ef.banners.gachagg', kind: 'banners', label: 'gacha.gg' },
    { id: 'ef.banners.game8', kind: 'banners', label: 'Game8' },
    { id: 'ef.farming.game8', kind: 'farming', label: 'Game8 (farming)' },
    { id: 'ef.skills.youtube', kind: 'skills', label: SKILLS_YOUTUBE },
    costsSource('ef')
  ],
  lc: [
    { id: 'lc.characters', kind: 'characters', label: 'gacha.gg' },
    { id: 'lc.tier.gachagg', kind: 'tier', label: 'gacha.gg' },
    { id: 'lc.tier.pocketgamer', kind: 'tier', label: 'PocketGamer' },
    { id: 'lc.tier.calculated', kind: 'tier', label: 'Gacha Hub (experimental)' },
    {
      id: 'lc.buildindex.gachagg',
      kind: 'build',
      label: 'gacha.gg and Limbus Company Tools (build index)'
    },
    { id: 'lc.codes.gachagg', kind: 'codes', label: 'gacha.gg' },
    { id: 'lc.banners.steam', kind: 'banners', label: 'Project Moon (Steam news)' },
    { id: 'lc.farming.gachagg', kind: 'farming', label: 'gacha.gg (guides)' },
    { id: 'lc.skills.saigo', kind: 'skills', label: 'Saigo No Dante and the texts of the game' },
    costsSource('lc')
  ],
  sp: [
    { id: 'sp.characters', kind: 'characters', label: 'gacha.gg' },
    { id: 'sp.tier.game8', kind: 'tier', label: 'Game8' },
    { id: 'sp.tier.pocketgamer', kind: 'tier', label: 'PocketGamer' },
    { id: 'sp.buildindex.game8', kind: 'build', label: 'Game8 (build index)' },
    { id: 'sp.codes.pockettactics', kind: 'codes', label: 'Pocket Tactics' },
    { id: 'sp.codes.gachagg', kind: 'codes', label: 'gacha.gg' },
    { id: 'sp.banners.gachagg', kind: 'banners', label: 'gacha.gg' },
    { id: 'sp.farming.game8', kind: 'farming', label: 'Game8 (farming)' },
    { id: 'sp.skills.youtube', kind: 'skills', label: SKILLS_YOUTUBE },
    costsSource('sp')
  ],
  czn: [
    { id: 'czn.characters', kind: 'characters', label: 'gacha.gg' },
    { id: 'czn.tier.game8', kind: 'tier', label: 'Game8' },
    { id: 'czn.tier.pocketgamer', kind: 'tier', label: 'PocketGamer' },
    { id: 'czn.tier.calculated', kind: 'tier', label: 'Gacha Hub (experimental)' },
    { id: 'czn.buildindex.game8', kind: 'build', label: 'Game8 (build index)' },
    { id: 'czn.codes.game8', kind: 'codes', label: 'Game8' },
    { id: 'czn.codes.pocketgamer', kind: 'codes', label: 'PocketGamer' },
    { id: 'czn.banners.gachagg', kind: 'banners', label: 'gacha.gg' },
    { id: 'czn.banners.game8', kind: 'banners', label: 'Game8' },
    { id: 'czn.farming.game8', kind: 'farming', label: 'Game8 (farming)' },
    { id: 'czn.skills.youtube', kind: 'skills', label: SKILLS_YOUTUBE },
    costsSource('czn')
  ],
  ww: [
    { id: 'ww.characters', kind: 'characters', label: 'gacha.gg and Game8' },
    { id: 'ww.tier.game8', kind: 'tier', label: 'Game8' },
    { id: 'ww.tier.gachagg', kind: 'tier', label: 'gacha.gg' },
    { id: 'ww.tier.pocketgamer', kind: 'tier', label: 'PocketGamer' },
    { id: 'ww.tier.calculated', kind: 'tier', label: 'Gacha Hub (experimental)' },
    { id: 'ww.buildindex.game8', kind: 'build', label: 'Game8 (build index)' },
    { id: 'ww.codes.game8', kind: 'codes', label: 'Game8' },
    { id: 'ww.codes.gachagg', kind: 'codes', label: 'gacha.gg' },
    { id: 'ww.banners.gachagg', kind: 'banners', label: 'gacha.gg' },
    { id: 'ww.banners.game8', kind: 'banners', label: 'Game8' },
    { id: 'ww.farming.game8', kind: 'farming', label: 'Game8 (farming)' },
    { id: 'ww.skills.official', kind: 'skills', label: 'Kuro Games and YouTube' },
    costsSource('ww')
  ],
  op: [
    { id: 'op.characters', kind: 'characters', label: 'Outerpedia' },
    { id: 'op.tier.outerpedia', kind: 'tier', label: 'Outerpedia' },
    { id: 'op.tier.gachagg', kind: 'tier', label: 'gacha.gg' },
    { id: 'op.tier.calculated', kind: 'tier', label: 'Gacha Hub (experimental)' },
    { id: 'op.buildindex.outerpedia', kind: 'build', label: 'Outerpedia (build index)' },
    { id: 'op.codes.outerpedia', kind: 'codes', label: 'Outerpedia' },
    { id: 'op.banners.outerpedia', kind: 'banners', label: 'Outerpedia' },
    { id: 'op.farming.outerpedia', kind: 'farming', label: 'Outerpedia (farming)' },
    { id: 'op.skills.outerpedia', kind: 'skills', label: 'Outerpedia and YouTube' },
    costsSource('op')
  ],
  fgo: [
    { id: 'fgo.characters', kind: 'characters', label: 'Atlas Academy and GamePress' },
    { id: 'fgo.tier.gamepress', kind: 'tier', label: 'GamePress' },
    { id: 'fgo.tier.gachagg', kind: 'tier', label: 'gacha.gg' },
    { id: 'fgo.tier.calculated', kind: 'tier', label: 'Gacha Hub (experimental)' },
    { id: 'fgo.buildindex.gamepress', kind: 'build', label: 'GamePress (build index)' },
    { id: 'fgo.codes.gachagg', kind: 'codes', label: 'gacha.gg' },
    { id: 'fgo.banners.gachagg', kind: 'banners', label: 'gacha.gg' },
    { id: 'fgo.farming', kind: 'farming', label: 'gacha.gg and GamePress (guides)' },
    { id: 'fgo.skills.atlas', kind: 'skills', label: 'Atlas Academy and YouTube' },
    costsSource('fgo'),
    benchSource('fgo')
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
  lc: {
    index: 'lc.buildindex.gachagg',
    label: 'gacha.gg and Limbus Company Tools',
    url: 'https://www.gacha.gg/limbus-company/characters'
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
  },
  ww: {
    index: 'ww.buildindex.game8',
    label: 'Game8',
    url: 'https://game8.co/games/Wuthering-Waves/archives/457465'
  },
  op: {
    index: 'op.buildindex.outerpedia',
    label: 'Outerpedia',
    url: 'https://outerpedia.com/characters'
  },
  fgo: {
    index: 'fgo.buildindex.gamepress',
    label: 'GamePress',
    url: 'https://grandorder.gamepress.gg/c/servants'
  }
}

/** Tier list the app only links to. */
export const LINKED_TIER_LIST: Partial<Record<GameId, { label: string; url: string }>> = {
  hsr: { label: 'Prydwen', url: 'https://www.prydwen.gg/star-rail/tier-list' },
  lc: { label: 'Great Limbus Library', url: 'https://gll-fun.com/limbus/en/tierlist/identities/' }
}
