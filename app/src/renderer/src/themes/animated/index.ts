import type { AnimatedTheme } from '../../../../shared/game-themes'
import { CardGrid } from '../../components/ArtCard'
import { CardTierView } from '../../components/CardTierView'
import { createElement } from 'react'
import type { GridProps, TierProps } from '../types'
import { cardWith } from './Card'

/** The mark that stands for each level of rarity. */
export const MARKS: Record<AnimatedTheme, string> = {
  express: '✦',
  eridu: '★',
  rhodes: '★',
  endfield: '■',
  mephisto: '✹',
  silver: '❖',
  chaos: '◆',
  solaris: '✧',
  mirsha: '✦',
  chaldea: '❂'
}

const cards = Object.fromEntries(
  Object.entries(MARKS).map(([theme, mark]) => [theme, cardWith(mark)])
) as Record<AnimatedTheme, ReturnType<typeof cardWith>>

/** The two lists of an animated theme: the same for all of them, with its own card. */
export const listsOf = (
  theme: AnimatedTheme
): {
  CharacterGrid: (props: GridProps) => React.JSX.Element
  TierListView: (props: TierProps) => React.JSX.Element
} => ({
  CharacterGrid: (props) => createElement(CardGrid, { ...props, Card: cards[theme] }),
  TierListView: (props) => createElement(CardTierView, { ...props, Card: cards[theme] })
})
