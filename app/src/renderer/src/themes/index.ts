import type { FC } from 'react'
import type { Settings } from '../../../main/settings'
import type { DetailProps, GridProps, TierProps } from './types'
import { PlaceholderDetail, PlaceholderGrid, PlaceholderTier } from './Placeholders'
import { CharacterGrid as CineGrid } from './cinematico/CharacterGrid'
import { CharacterDetail as CineDetail } from './cinematico/CharacterDetail'
import { TierListView as CineTier } from './cinematico/TierListView'
import { CharacterGrid as CollGrid } from './collezione/CharacterGrid'
import { CharacterDetail as CollDetail } from './collezione/CharacterDetail'
import { TierListView as CollTier } from './collezione/TierListView'
import './cinematico/tokens.css'
import './cinematico/views.css'
import './collezione/tokens.css'
import './collezione/views.css'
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
  cinematico: { label: 'Cinematic', views: { CharacterGrid: CineGrid, CharacterDetail: CineDetail, TierListView: CineTier } },
  collezione: { label: 'Collection', views: { CharacterGrid: CollGrid, CharacterDetail: CollDetail, TierListView: CollTier } },
  tattico: { label: 'Tactical', views: placeholder }
}
