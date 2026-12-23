import { useState } from 'react'
import { toImgUrl } from '../../../shared/imgUrl'

const PICTURES = 'https://raw.githubusercontent.com/yuanyan3060/ArknightsGameResource/main/enemy'

/** Best first: a stronger version of an enemy ("..._2") often has only the picture of the first one. */
// eslint-disable-next-line react-refresh/only-export-components
export function enemyPictures(id: string): string[] {
  const first = id.replace(/_\d$/, '')
  return [...new Set([id, first])].map((e) => `${PICTURES}/${e}.png`)
}

/** Nothing when there is no picture: the name is always written beside it. */
export function EnemyPicture({ id }: { id: string }): React.JSX.Element {
  const [failed, setFailed] = useState(0)
  const url = enemyPictures(id)[failed]
  return url ? (
    <img
      className="enemy-picture"
      src={toImgUrl(url)}
      alt=""
      loading="lazy"
      onError={() => setFailed(failed + 1)}
    />
  ) : (
    <span className="enemy-picture enemy-unknown">?</span>
  )
}
