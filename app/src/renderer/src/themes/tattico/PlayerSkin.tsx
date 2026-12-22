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

/** Radio module in the top bar: the channel is the playlist, the meter is the position in the track. */
export function PlayerSkin({ player }: { player: Player }): React.JSX.Element {
  const channel = player.source === 'youtube' ? player.playlistIndex + 1 : 0
  return (
    <>
      <div className="tact-radio">
        <div className="tact-channel" aria-hidden="true">
          CH {String(channel).padStart(2, '0')}
          <br />
          OST
        </div>
        <div className="tact-meter">
          <TrackName player={player} />
          <SeekSlider player={player} />
        </div>
        <div className="tact-clock">
          <Elapsed player={player} /> / <Total player={player} />
        </div>
        <Transport player={player} />
        <Volume player={player} />
        <FoldButton player={player} />
      </div>
      <SourceRow player={player} />
    </>
  )
}
