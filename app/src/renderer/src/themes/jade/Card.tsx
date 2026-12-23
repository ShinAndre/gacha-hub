import { ArtCard, type CardProps } from '../../components/ArtCard'

/** Borderless card, with a jade line under the owned ones (jade-line). In the tier list: icon and name on one line. */
export function Card(props: CardProps): React.JSX.Element {
  const tier = props.size === 'tier'
  return (
    <ArtCard
      {...props}
      className={props.owned ? 'jade-line' : ''}
      mark={tier ? undefined : '★'}
    />
  )
}
