import { isAddedId } from '../../shared/added-id'
import { GAMES } from '../../shared/games'
import type { GameId } from '../../shared/types'
import { addedProviders } from './added'
import type { Provider } from './types'
import { hsrCharacters } from './hsr/characters'
import { hsrTierGame8 } from './hsr/tier-game8'
import { hsrTierBeebom } from './hsr/tier-beebom'
import { calculatedProvider } from './ranking/calculated'
import {
  akCalculation,
  cznCalculation,
  efCalculation,
  fgoCalculation,
  hsrCalculation,
  lcCalculation,
  opCalculation,
  wwCalculation,
  zzzCalculation
} from './ranking/calculations'
import { hsrBuildIndexGame8 } from './hsr/build-game8'
import {
  akBuildIndex,
  cznBuildIndex,
  efBuildIndex,
  spBuildIndex,
  wwBuildIndex,
  zzzBuildIndex
} from './builds/indexes'
import { game8Codes } from './codes-game8'
import { gachaggCodes } from './codes-gachagg'
import { listedCodes } from './codes-lists'
import { hoyoCodes, hsrCodesHoyo } from './hsr/codes-hoyo'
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
import { lcCharacters } from './lc/characters'
import { lcTierGachagg, lcTierPocketgamer } from './lc/tiers'
import { lcBuildIndex } from './lc/builds'
import { lcFarming } from './lc/farming'
import { lcSkills } from './lc/skills'
import { spCharacters } from './sp/characters'
import { spTierGame8 } from './sp/tier-game8'
import { spTierPocketgamer } from './sp/tier-pocketgamer'
import { cznCharacters } from './czn/characters'
import { cznTierGame8 } from './czn/tier-game8'
import { cznTierPocketgamer } from './czn/tier-pocketgamer'
import { wwCharacters } from './ww/characters'
import { fgoBuildIndex } from './fgo/builds'
import { fgoCharacters } from './fgo/characters'
import { fgoFarming } from './fgo/farming'
import { fgoSkills } from './fgo/skills'
import { fgoTierGachagg, fgoTierGamepress } from './fgo/tiers'
import { opBuildIndex } from './op/builds'
import { opCharacters } from './op/characters'
import { opCodes } from './op/codes'
import { opFarming } from './op/farming'
import { opSkills } from './op/skills'
import { opTierGachagg, opTierOuterpedia } from './op/tiers'
import { wwSkills } from './ww/skills'
import { wwTierGachagg, wwTierGame8, wwTierPocketgamer } from './ww/tiers'
import {
  akFarming,
  cznFarming,
  efFarming,
  hsrFarming,
  spFarming,
  wwFarming,
  zzzFarming
} from './farming'
import { game8Banners } from './banners/game8'
import { gachaggBanners } from './banners/gachagg'
import { hoyolabBanners } from './banners/hoyolab'
import { lcBanners } from './banners/lc'
import { opBanners } from './banners/op'
import { hoyowikiSkills } from './skills-hoyowiki'
import { youtubeSkills } from './skills-youtube'
import { akMaterials } from './ak/materials-penguin'
import { akStages } from './ak/stages'

const G8 = 'https://game8.co/games'

const PROVIDERS: Partial<Record<GameId, unknown[]>> = {
  hsr: [
    hsrCharacters,
    hsrTierGame8,
    hsrTierBeebom,
    calculatedProvider(hsrCalculation),
    hsrBuildIndexGame8,
    hsrCodesHoyo,
    hsrCodesPocketgamer,
    gachaggBanners('hsr', 'honkai-star-rail'),
    hoyolabBanners('hsr'),
    game8Banners('hsr', 'Honkai-Star-Rail/archives/415899'),
    hsrFarming,
    hoyowikiSkills('hsr')
  ],
  zzz: [
    zzzCharacters,
    zzzTierGame8,
    zzzTierPocketTactics,
    calculatedProvider(zzzCalculation),
    zzzBuildIndex,
    hoyoCodes('zzz', 'nap'),
    game8Codes('zzz', `${G8}/Zenless-Zone-Zero/archives/435683`),
    gachaggBanners('zzz', 'zenless-zone-zero'),
    hoyolabBanners('zzz'),
    game8Banners('zzz', 'Zenless-Zone-Zero/archives/460160'),
    zzzFarming,
    hoyowikiSkills('zzz')
  ],
  ak: [
    akCharacters,
    akTierPocketgamer,
    akTierPocketTactics,
    calculatedProvider(akCalculation),
    akBuildIndex,
    gachaggCodes('ak', 'arknights'),
    gachaggBanners('ak', 'arknights'),
    akFarming,
    akMaterials,
    akStages,
    youtubeSkills('ak')
  ],
  ef: [
    efCharacters,
    efTierGame8,
    efTierPocketgamer,
    calculatedProvider(efCalculation),
    efBuildIndex,
    game8Codes('ef', `${G8}/Arknights-Endfield/archives/571509`),
    gachaggCodes('ef', 'arknights-endfield'),
    gachaggBanners('ef', 'arknights-endfield'),
    game8Banners('ef', 'Arknights-Endfield/archives/529966'),
    efFarming,
    youtubeSkills('ef')
  ],
  lc: [
    lcCharacters,
    lcTierGachagg,
    lcTierPocketgamer,
    calculatedProvider(lcCalculation),
    lcBuildIndex,
    gachaggCodes('lc', 'limbus-company'),
    lcBanners,
    lcFarming,
    lcSkills
  ],
  sp: [
    spCharacters,
    spTierGame8,
    spTierPocketgamer,
    spBuildIndex,
    listedCodes(
      'sp',
      'pockettactics',
      'Pocket Tactics',
      'https://www.pockettactics.com/silver-palace/codes'
    ),
    gachaggCodes('sp', 'silver-palace'),
    gachaggBanners('sp', 'silver-palace'),
    spFarming,
    youtubeSkills('sp')
  ],
  czn: [
    cznCharacters,
    cznTierGame8,
    cznTierPocketgamer,
    calculatedProvider(cznCalculation),
    cznBuildIndex,
    game8Codes('czn', `${G8}/Chaos-Zero-Nightmare/archives/557967`),
    listedCodes(
      'czn',
      'pocketgamer',
      'PocketGamer',
      'https://www.pocketgamer.com/chaos-zero-nightmare/codes/'
    ),
    gachaggBanners('czn', 'chaos-zero-nightmare'),
    game8Banners('czn', 'Chaos-Zero-Nightmare/archives/560779'),
    cznFarming,
    youtubeSkills('czn')
  ],
  ww: [
    wwCharacters,
    wwTierGame8,
    wwTierGachagg,
    wwTierPocketgamer,
    calculatedProvider(wwCalculation),
    wwBuildIndex,
    game8Codes('ww', `${G8}/Wuthering-Waves/archives/453149`),
    gachaggCodes('ww', 'wuthering-waves'),
    gachaggBanners('ww', 'wuthering-waves'),
    game8Banners('ww', 'Wuthering-Waves/archives/452883'),
    wwFarming,
    wwSkills
  ],
  op: [
    opCharacters,
    opTierOuterpedia,
    opTierGachagg,
    calculatedProvider(opCalculation),
    opBuildIndex,
    opCodes,
    opBanners,
    opFarming,
    opSkills
  ],
  fgo: [
    fgoCharacters,
    fgoTierGamepress,
    fgoTierGachagg,
    calculatedProvider(fgoCalculation),
    fgoBuildIndex,
    gachaggCodes('fgo', 'fate-grand-order'),
    gachaggBanners('fgo', 'fate-grand-order'),
    fgoFarming,
    fgoSkills
  ]
}

export function providersFor(game: GameId): Provider<unknown>[] {
  if (isAddedId(game)) {
    const name = GAMES.find((g) => g.id === game)?.name
    return name === undefined ? [] : addedProviders({ id: game, name })
  }
  return (PROVIDERS[game] ?? []) as Provider<unknown>[]
}
