import type { FC } from 'react'
import type { Settings } from '../../../main/settings'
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
import './cinematico/tokens.css'
import './cinematico/views.css'
import './collezione/tokens.css'
import './collezione/views.css'
import './tattico/tokens.css'
import './tattico/views.css'

export interface ThemeViews {
  CharacterGrid: FC<GridProps>
  CharacterDetail: FC<DetailProps>
  TierListView: FC<TierProps>
}

export const THEMES: Record<Settings['theme'], { label: string; views: ThemeViews }> = {
  cinematico: { label: 'Cinematic', views: { CharacterGrid: CineGrid, CharacterDetail: CineDetail, TierListView: CineTier } },
  collezione: { label: 'Collection', views: { CharacterGrid: CollGrid, CharacterDetail: CollDetail, TierListView: CollTier } },
  tattico: { label: 'Tactical', views: { CharacterGrid: TactGrid, CharacterDetail: TactDetail, TierListView: TactTier } }
}
