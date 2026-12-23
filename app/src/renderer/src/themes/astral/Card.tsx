import { ArtCard, type CardProps } from '../../components/ArtCard'

/** Star-chart card, with a gold line under the owned ones (astral-line). In the tier list: a round icon. */
export function Card(props: CardProps): React.JSX.Element {
  const tier = props.size === 'tier'
  return (
    <ArtCard
      {...props}
      className={props.owned ? 'astral-line' : ''}
      mark={tier ? undefined : '✦'}
    />
  )
}
