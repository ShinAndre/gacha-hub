import type { Player } from '../../components/useMusic'
import {
  Elapsed,
  FoldButton,
  SeekSlider,
  SourceRow,
  Total,
  TrackName,
  Transport,
  Volume
} from '../../components/PlayerParts'

/** One row of controls: the play button and the track take the shape of the theme. */
export function PlayerSkin({ player }: { player: Player }): React.JSX.Element {
  return (
    <>
      <div className="anim-deck">
        <Transport player={player} />
        <TrackName player={player} />
        <div className="anim-seek">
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
