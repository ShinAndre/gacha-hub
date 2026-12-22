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

/** Record card at the foot of the sidebar. */
export function PlayerSkin({ player }: { player: Player }): React.JSX.Element {
  return (
    <div className="coll-record">
      <div className="coll-record-head">
        <span className="coll-disc">
          <Icon name="note" />
        </span>
        <TrackName player={player} />
        <FoldButton player={player} />
      </div>
      <div className="coll-record-seek">
        <Elapsed player={player} />
        <SeekSlider player={player} />
        <Total player={player} />
      </div>
      <div className="coll-record-keys">
        <Transport player={player} />
        <Volume player={player} />
      </div>
      <SourceRow player={player} />
    </div>
  )
}
