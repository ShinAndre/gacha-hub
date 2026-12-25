import { useEffect, useState } from 'react'
import { clearCache, useStore } from '../store'

/** Where the downloaded data and images are, and how to delete them. */
export function CacheSettings(): React.JSX.Element {
  const { clearing, clearFailed } = useStore()
  const [path, setPath] = useState('')
  const [openFailed, setOpenFailed] = useState(false)
  useEffect(() => {
    let alive = true
    window.hub.getCacheDir().then(
      (p) => {
        if (alive) setPath(p)
      },
      (e) => console.error('cache folder not read', e)
    )
    return () => {
      alive = false
    }
  }, [])
  const open = (): void => {
    setOpenFailed(false)
    window.hub.openCacheDir().catch(() => setOpenFailed(true))
  }
  const clear = (): void => {
    if (window.confirm('Clear the cache? Data and images will be downloaded again.'))
      void clearCache()
  }
  return (
    <>
      <h3>Cache</h3>
      <p>
        {window.phone ? (
          'Downloaded data, and the images seen so far, are kept on the phone.'
        ) : (
          <>
            Downloaded data and images are in the subfolders “data” and “images” of: <b>{path}</b>
          </>
        )}
      </p>
      <div className="settings-actions">
        {!window.phone && (
          <button type="button" className="shell-button" onClick={open}>
            Open cache folder
          </button>
        )}
        <button type="button" className="shell-button" disabled={clearing} onClick={clear}>
          {clearing ? 'Clearing…' : 'Clear cache'}
        </button>
      </div>
      {openFailed && (
        <p className="form-error" role="alert">
          The cache folder could not be opened.
        </p>
      )}
      {clearFailed !== 'no' && (
        <p className="form-error" role="alert">
          The cache could not be cleared completely.
          {clearFailed === 'stuck' &&
            ' The disk is not answering: close Gacha Hub, open it again and retry.'}
        </p>
      )}
    </>
  )
}
