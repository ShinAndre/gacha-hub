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

/** Diamonds again: the play button is one, the track is a row of them. */
export function PlayerSkin({ player }: { player: Player }): React.JSX.Element {
  return (
    <>
      <div className="ruby-deck">
        <Transport player={player} />
        <TrackName player={player} />
        <div className="ruby-seek">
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
