import type { GridProps } from '../types'
import { CardGrid } from '../../components/ArtCard'
import { Card } from './Card'

export function CharacterGrid(props: GridProps): React.JSX.Element {
  return <CardGrid {...props} Card={Card} />
}
