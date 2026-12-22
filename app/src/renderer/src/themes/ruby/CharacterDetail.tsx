import type { DetailProps } from '../types'
import { elementStyle } from '../../components/themeHooks'
import {
  BuildPart,
  Identity,
  OwnEquipment,
  Portrait,
  TeamsPart
} from '../../components/DetailParts'

/** Wide banner with the portrait in front of a large diamond, then rounded cards in columns. */
export function CharacterDetail(props: DetailProps): React.JSX.Element {
  const { character, showcase, build } = props
  return (
    <article
      key={character.id}
      className="part-detail ruby-detail"
      style={elementStyle(character.element)}
    >
      <header className="ruby-banner">
        <Identity {...props} mark="◆" />
        <div className="ruby-figure">
          <Portrait character={character} />
        </div>
      </header>
      <div className={`ruby-cards${showcase ? '' : ' no-showcase'}`}>
        {showcase && <OwnEquipment showcase={showcase} build={build} relicLayout="list" />}
        <BuildPart {...props} />
        <TeamsPart {...props} />
      </div>
    </article>
  )
}
