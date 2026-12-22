import type { DetailProps } from '../types'
import { elementStyle } from '../../components/themeHooks'
import {
  BuildPart,
  Identity,
  OwnEquipment,
  Portrait,
  TeamsPart
} from '../../components/DetailParts'

/** Hanging scroll with the portrait on the left, one column to read on the right with the titles in its margin. */
export function CharacterDetail(props: DetailProps): React.JSX.Element {
  const { character, showcase, build } = props
  return (
    <article
      key={character.id}
      className="part-detail jade-detail"
      style={elementStyle(character.element)}
    >
      <div className="jade-page">
        <header className="jade-scroll">
          <Portrait character={character} />
          <Identity {...props} mark="★" />
        </header>
        <div className="jade-text">
          {showcase && <OwnEquipment showcase={showcase} build={build} relicLayout="table" />}
          <BuildPart {...props} />
          <TeamsPart {...props} />
        </div>
      </div>
    </article>
  )
}
