import type { DetailProps } from '../types'
import { elementStyle } from '../../components/themeHooks'
import {
  BuildPart,
  Identity,
  OwnEquipment,
  Portrait,
  TeamsPart
} from '../../components/DetailParts'

/** Star chart: the portrait in the central orbit, own equipment and recommended build on its two sides. */
export function CharacterDetail(props: DetailProps): React.JSX.Element {
  const { character, showcase, build } = props
  return (
    <article
      key={character.id}
      className={`part-detail astral-detail${showcase ? '' : ' no-showcase'}`}
      style={elementStyle(character.element)}
    >
      <div className="astral-chart">
        <header className="astral-centre">
          <div className="astral-orbit">
            <Portrait character={character} />
          </div>
          <Identity {...props} mark="✦" />
        </header>
        {showcase && <OwnEquipment showcase={showcase} build={build} relicLayout="list" />}
        <BuildPart {...props} />
        <TeamsPart {...props} />
      </div>
    </article>
  )
}
