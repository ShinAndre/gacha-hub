import type { FC } from 'react'
import type { DetailProps } from '../types'
import { elementStyle } from '../../components/themeHooks'
import {
  BuildPart,
  Identity,
  OwnEquipment,
  Portrait,
  TeamsPart
} from '../../components/DetailParts'

/** A wide banner, with the portrait in front of the sign of the theme that moves, then panels in columns. */
export function detailWith(mark: string): FC<DetailProps> {
  return function AnimatedDetail(props: DetailProps) {
    const { character, showcase, build } = props
    return (
      <article
        key={character.id}
        className="part-detail anim-detail"
        style={elementStyle(character.element)}
      >
        <header className="anim-banner">
          <Identity {...props} mark={mark} />
          <div className="anim-figure">
            <Portrait character={character} />
          </div>
        </header>
        <div className={`anim-panels${showcase ? '' : ' no-showcase'}`}>
          {showcase && <OwnEquipment showcase={showcase} build={build} relicLayout="list" />}
          <BuildPart {...props} />
          <TeamsPart {...props} />
        </div>
      </article>
    )
  }
}
