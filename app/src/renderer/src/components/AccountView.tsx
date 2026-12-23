import { useEffect, useRef, useState } from 'react'
import type { GameId, Showcase, SourceState } from '../../../shared/types'
import { Picture } from './Picture'
import { useBuild } from '../hooks'
import { applySource } from '../store'
import { EquipPanel } from './EquipPanel'
import { SourceBadge } from './SourceBadge'

export function AccountView({
  game,
  showcase,
  state
}: {
  game: GameId
  showcase: Showcase | null
  state: SourceState | null
}): React.JSX.Element {
  const [uid, setUid] = useState(showcase?.uid ?? '')
  const dirty = useRef(false)
  const shownUid = showcase?.uid
  useEffect(() => {
    if (shownUid && !dirty.current) setUid(shownUid)
  }, [shownUid])
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [openId, setOpenId] = useState<string | null>(null)
  const { build } = useBuild(game, openId)
  const open = showcase?.characters.find((c) => c.id === openId)

  const link = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault()
    const v = uid.trim()
    if (!/^\d{9,10}$/.test(v)) {
      setError('Invalid UID')
      return
    }
    setError(null)
    setBusy(true)
    try {
      const r = await window.hub.linkAccount(game, v)
      // The error is about the UID just typed: the showcase on the page is still the one it was.
      if (r.data || !showcase) applySource(r.state, r.data)
      if (r.state.state === 'fresh') dirty.current = false
      // also a fresh showcase has one, when it could not be saved
      if (r.state.error) setError(r.state.error)
    } catch {
      setError('Linking failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="account-view">
      {state && <SourceBadge source={state} />}
      <form onSubmit={(e) => void link(e)}>
        <label>
          UID{' '}
          <input
            value={uid}
            onChange={(e) => {
              dirty.current = true
              setUid(e.target.value)
            }}
            inputMode="numeric"
          />
        </label>{' '}
        <button type="submit" className="shell-button primary" disabled={busy}>
          Link
        </button>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
      </form>
      {!showcase ? (
        !error && <p>{state?.error ?? 'No account linked.'}</p>
      ) : (
        <>
          <p>
            {showcase.nickname} (UID {showcase.uid}), level {showcase.level}
          </p>
          <ul className="showcase-grid">
            {showcase.characters.map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  className="shell-button"
                  aria-current={c.id === openId ? 'true' : undefined}
                  onClick={() => setOpenId(c.id === openId ? null : c.id)}
                >
                  <Picture url={c.icon} shape="face" alt="" width={48} height={48} /> {c.name} Lv{' '}
                  {c.level}
                </button>
              </li>
            ))}
          </ul>
          {open && <EquipPanel key={open.id} character={open} recommended={build} />}
        </>
      )}
    </section>
  )
}
