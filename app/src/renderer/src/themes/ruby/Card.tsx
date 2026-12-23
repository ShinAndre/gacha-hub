import { ArtCard, type CardProps } from '../../components/ArtCard'

/** Card with the rarity as diamonds; the ones not owned are faded, with a dashed border (ruby-dashed). */
export function Card(props: CardProps): React.JSX.Element {
  return <ArtCard {...props} className={props.owned ? '' : 'ruby-dashed'} shape="card" mark="◆" />
}
