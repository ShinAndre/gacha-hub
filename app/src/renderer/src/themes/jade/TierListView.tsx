import type { TierProps } from '../types'
import { CardTierView } from '../../components/CardTierView'
import { Card } from './Card'

export function TierListView(props: TierProps): React.JSX.Element {
  return <CardTierView {...props} Card={Card} />
}
