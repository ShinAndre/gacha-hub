import type { GridProps } from '../types'
import { Unit } from './Unit'

export function CharacterGrid({ characters, owned, onOpen }: GridProps): React.JSX.Element {
  return (
    <ul className="tact-grid">
      {characters.map((c) => (
        <li key={c.id}>
          <Unit character={c} size="grid" owned={owned.has(c.id)} onOpen={onOpen} />
        </li>
      ))}
    </ul>
  )
}
