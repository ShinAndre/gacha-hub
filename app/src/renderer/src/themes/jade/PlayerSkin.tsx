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

/** A note at the end of the scroll: no box, one jade line that fills up. */
export function PlayerSkin({ player }: { player: Player }): React.JSX.Element {
  return (
    <>
      <div className="jade-note-head">
        <TrackName player={player} />
        <FoldButton player={player} />
      </div>
      <SeekSlider player={player} />
      <div className="jade-note-time">
        <Elapsed player={player} />
        <Total player={player} />
      </div>
      <div className="jade-note-keys">
        <Transport player={player} />
        <Volume player={player} />
      </div>
      <SourceRow player={player} />
    </>
  )
}
