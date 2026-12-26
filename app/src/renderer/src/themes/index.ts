import type { FC } from 'react'
import type { Settings } from '../../../main/settings'
import type { Player } from '../components/useMusic'
import type { DetailProps, GridProps, TierProps } from './types'
import { CharacterGrid as CineGrid } from './cinematico/CharacterGrid'
import { CharacterDetail as CineDetail } from './cinematico/CharacterDetail'
import { TierListView as CineTier } from './cinematico/TierListView'
import { CharacterGrid as CollGrid } from './collezione/CharacterGrid'
import { CharacterDetail as CollDetail } from './collezione/CharacterDetail'
import { TierListView as CollTier } from './collezione/TierListView'
import { CharacterGrid as TactGrid } from './tattico/CharacterGrid'
import { CharacterDetail as TactDetail } from './tattico/CharacterDetail'
import { TierListView as TactTier } from './tattico/TierListView'
import { CharacterGrid as AstralGrid } from './astral/CharacterGrid'
import { CharacterDetail as AstralDetail } from './astral/CharacterDetail'
import { TierListView as AstralTier } from './astral/TierListView'
import { CharacterGrid as JadeGrid } from './jade/CharacterGrid'
import { CharacterDetail as JadeDetail } from './jade/CharacterDetail'
import { TierListView as JadeTier } from './jade/TierListView'
import { CharacterGrid as RubyGrid } from './ruby/CharacterGrid'
import { CharacterDetail as RubyDetail } from './ruby/CharacterDetail'
import { TierListView as RubyTier } from './ruby/TierListView'
import { PlayerSkin as CinePlayer } from './cinematico/PlayerSkin'
import { PlayerSkin as CollPlayer } from './collezione/PlayerSkin'
import { PlayerSkin as TactPlayer } from './tattico/PlayerSkin'
import { PlayerSkin as AstralPlayer } from './astral/PlayerSkin'
import { PlayerSkin as JadePlayer } from './jade/PlayerSkin'
import { PlayerSkin as RubyPlayer } from './ruby/PlayerSkin'
import { PlayerSkin as AnimatedPlayer } from './animated/PlayerSkin'
import { detailWith } from './animated/CharacterDetail'
import { listsOf, MARKS } from './animated'
import type { AnimatedTheme } from '../../../shared/game-themes'
import './cinematico/tokens.css'
import './cinematico/views.css'
import './collezione/tokens.css'
import './collezione/views.css'
import './tattico/tokens.css'
import './tattico/views.css'
import '../components/parts.css'
import '../components/skills.css'
import '../components/guides.css'
import '../components/motion.css'
import '../components/compare.css'
import '../components/player.css'
import './astral/tokens.css'
import './astral/views.css'
import './jade/tokens.css'
import './jade/views.css'
import './ruby/tokens.css'
import './ruby/views.css'
import './cinematico/player.css'
import './collezione/player.css'
import './tattico/player.css'
import './astral/player.css'
import './jade/player.css'
import './ruby/player.css'
import './animated/views.css'
import './animated/player.css'
import './express/tokens.css'
import './express/light.css'
import './express/views.css'
import './eridu/tokens.css'
import './eridu/light.css'
import './eridu/views.css'
import './rhodes/tokens.css'
import './rhodes/light.css'
import './rhodes/views.css'
import './endfield/tokens.css'
import './endfield/light.css'
import './endfield/views.css'
import './mephisto/tokens.css'
import './mephisto/light.css'
import './mephisto/views.css'
import './silver/tokens.css'
import './silver/light.css'
import './silver/views.css'
import './chaos/tokens.css'
import './chaos/light.css'
import './chaos/views.css'
import './solaris/tokens.css'
import './solaris/light.css'
import './solaris/views.css'
import './mirsha/tokens.css'
import './mirsha/light.css'
import './mirsha/views.css'
import './chaldea/tokens.css'
import './chaldea/light.css'
import './chaldea/views.css'

export interface ThemeViews {
  CharacterGrid: FC<GridProps>
  CharacterDetail: FC<DetailProps>
  TierListView: FC<TierProps>
}

/** Where the music player sits: above or below the page, or under the list of games. */
export type PlayerPlace = 'top' | 'bottom' | 'sidebar'

export interface Theme {
  label: string
  views: ThemeViews
  player: { place: PlayerPlace; Skin: FC<{ player: Player }> }
}

const animated = (theme: AnimatedTheme, label: string): Theme => ({
  label,
  views: { ...listsOf(theme), CharacterDetail: detailWith(MARKS[theme]) },
  player: { place: 'bottom', Skin: AnimatedPlayer }
})

export const THEMES: Record<Settings['theme'], Theme> = {
  cinematico: {
    label: 'Cinematic',
    views: { CharacterGrid: CineGrid, CharacterDetail: CineDetail, TierListView: CineTier },
    player: { place: 'bottom', Skin: CinePlayer }
  },
  collezione: {
    label: 'Collection',
    views: { CharacterGrid: CollGrid, CharacterDetail: CollDetail, TierListView: CollTier },
    player: { place: 'sidebar', Skin: CollPlayer }
  },
  tattico: {
    label: 'Tactical',
    views: { CharacterGrid: TactGrid, CharacterDetail: TactDetail, TierListView: TactTier },
    player: { place: 'top', Skin: TactPlayer }
  },
  astral: {
    label: 'Astral',
    views: { CharacterGrid: AstralGrid, CharacterDetail: AstralDetail, TierListView: AstralTier },
    player: { place: 'bottom', Skin: AstralPlayer }
  },
  jade: {
    label: 'Jade',
    views: { CharacterGrid: JadeGrid, CharacterDetail: JadeDetail, TierListView: JadeTier },
    player: { place: 'sidebar', Skin: JadePlayer }
  },
  ruby: {
    label: 'Ruby',
    views: { CharacterGrid: RubyGrid, CharacterDetail: RubyDetail, TierListView: RubyTier },
    player: { place: 'bottom', Skin: RubyPlayer }
  },
  express: animated('express', 'Astral Express'),
  eridu: animated('eridu', 'New Eridu'),
  rhodes: animated('rhodes', 'Rhodes Island'),
  endfield: animated('endfield', 'Endfield'),
  mephisto: animated('mephisto', 'Mephistopheles'),
  silver: animated('silver', 'Silver Fog'),
  chaos: animated('chaos', 'Chaos'),
  solaris: animated('solaris', 'Solaris-3'),
  mirsha: animated('mirsha', 'Mirsha'),
  chaldea: animated('chaldea', 'Chaldea')
}
