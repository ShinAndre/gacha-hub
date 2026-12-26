import { useEffect, useRef, useState } from 'react'
import { toImgUrl } from '../../../shared/imgUrl'
import type { Look } from '../../../shared/types'
import './looks.css'

/**
 * The figures of the open character: the one picked takes the place of its portrait, once it has arrived. Remount (key)
 * per character.
 */
export function Looks({
  looks,
  picked,
  onPick
}: {
  looks: Look[]
  picked: string
  onPick: (picture: string) => void
}): React.JSX.Element {
  const [wait, setWait] = useState<{ picture: string; failed?: true } | null>(null)
  /** the one asked for last: an earlier one that arrives later is not shown */
  const asked = useRef<string | null>(null)
  useEffect(() => () => void (asked.current = null), [])
  // their site is slow: they start to arrive as soon as the page is open, before anyone picks one
  useEffect(() => {
    for (const { picture } of looks) new Image().src = toImgUrl(picture)
  }, [looks])
  const pick = (picture: string): void => {
    asked.current = picture
    if (picture === picked) return setWait(null)
    setWait({ picture })
    const image = new Image()
    image.onload = () => {
      if (asked.current !== picture) return
      setWait(null)
      onPick(picture)
    }
    image.onerror = () => {
      if (asked.current === picture) setWait({ picture, failed: true })
    }
    image.src = toImgUrl(picture)
  }
  const waited = wait && looks.find((l) => l.picture === wait.picture)
  return (
    <section className="looks" aria-label="Ascensions and costumes">
      <ul>
        {looks.map((l) => (
          <li key={l.picture}>
            <button
              type="button"
              aria-pressed={l.picture === picked}
              data-wait={(wait?.picture === l.picture && !wait.failed) || undefined}
              onClick={() => pick(l.picture)}
            >
              <img src={toImgUrl(l.small)} alt="" draggable={false} />
              <span>{l.name}</span>
            </button>
          </li>
        ))}
      </ul>
      <p role="status">
        {waited &&
          (wait.failed
            ? `The picture of ${waited.name} did not arrive. Click it to try again.`
            : `Downloading ${waited.name}…`)}
      </p>
    </section>
  )
}
