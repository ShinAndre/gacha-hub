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

/** The track is a course on the chart: a line along the top with a star on it. */
export function PlayerSkin({ player }: { player: Player }): React.JSX.Element {
  return (
    <>
      <div className="astral-course">
        <Elapsed player={player} />
        <SeekSlider player={player} />
        <Total player={player} />
      </div>
      <div className="astral-helm">
        <TrackName player={player} />
        <Transport player={player} />
        <div className="astral-helm-end">
          <Volume player={player} />
          <FoldButton player={player} />
        </div>
      </div>
      <SourceRow player={player} />
    </>
  )
}
