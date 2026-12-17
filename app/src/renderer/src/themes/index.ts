import type { FC } from 'react'
import type { Settings } from '../../../main/settings'
import type { DetailProps, GridProps, TierProps } from './types'
import { PlaceholderDetail, PlaceholderGrid, PlaceholderTier } from './Placeholders'
import { CharacterGrid as CineGrid } from './cinematico/CharacterGrid'
import { CharacterDetail as CineDetail } from './cinematico/CharacterDetail'
import { TierListView as CineTier } from './cinematico/TierListView'
import './cinematico/tokens.css'
import './cinematico/views.css'
import './collezione/tokens.css'
import './tattico/tokens.css'

export interface ThemeViews {
  CharacterGrid: FC<GridProps>
  CharacterDetail: FC<DetailProps>
  TierListView: FC<TierProps>
}

const placeholder: ThemeViews = {
  CharacterGrid: PlaceholderGrid,
  CharacterDetail: PlaceholderDetail,
  TierListView: PlaceholderTier
}

export const THEMES: Record<Settings['theme'], { label: string; views: ThemeViews }> = {
  cinematico: { label: 'Cinematico', views: { CharacterGrid: CineGrid, CharacterDetail: CineDetail, TierListView: CineTier } },
  collezione: { label: 'Collezione', views: placeholder },
  tattico: { label: 'Tattico', views: placeholder }
}
