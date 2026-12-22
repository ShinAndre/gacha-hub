import type { Player } from '../../components/useMusic'
import {
  Elapsed,
  FoldButton,
  Icon,
  SeekSlider,
  SourceRow,
  Total,
  TrackName,
  Transport,
  Volume
} from '../../components/PlayerParts'

/** Capsule floating under the scene. */
export function PlayerSkin({ player }: { player: Player }): React.JSX.Element {
  return (
    <>
      <div className="cine-bar">
        <span className="cine-disc">
          <Icon name="note" />
        </span>
        <TrackName player={player} />
        <Transport player={player} />
        <div className="cine-seek">
          <Elapsed player={player} />
          <SeekSlider player={player} />
          <Total player={player} />
        </div>
        <Volume player={player} />
        <FoldButton player={player} />
      </div>
      <SourceRow player={player} />
    </>
  )
}
