import type { GridProps } from '../types'
import { Card } from './Card'

export function CharacterGrid({ characters, owned, onOpen }: GridProps): React.JSX.Element {
  return (
    <ul className="coll-shelf">
      {characters.map((c) => (
        <li key={c.id}>
          <Card character={c} owned={owned.has(c.id)} onOpen={onOpen} />
        </li>
      ))}
    </ul>
  )
}
