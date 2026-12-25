import type { FC } from 'react'
import { ArtCard, type CardProps } from '../../components/ArtCard'

/** The card of an animated theme: its shape and what it does under the mouse are in the styles of the theme. */
export function cardWith(mark: string): FC<CardProps> {
  return function AnimatedCard(props) {
    return <ArtCard {...props} className="anim-card" shape="card" mark={mark} />
  }
}
