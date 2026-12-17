import { useEffect, useRef, useState } from 'react'
import type { GameId, Showcase, SourceState } from '../../../shared/types'
import { toImgUrl } from '../../../shared/imgUrl'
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
      setError('UID non valido')
      return
    }
    setError(null)
    setBusy(true)
    try {
      const r = await window.hub.linkAccount(game, v)
      applySource(r.state, r.data)
      if (r.state.state === 'fresh') dirty.current = false
      if (r.state.state !== 'fresh' && r.state.error) setError(r.state.error)
    } catch {
      setError('Collegamento non riuscito')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="account-view">
      {state && <SourceBadge source={state} />}
      <form onSubmit={(e) => void link(e)}>
        <label>
          UID <input value={uid} onChange={(e) => {
            dirty.current = true
            setUid(e.target.value)
          }} inputMode="numeric" />
        </label>{' '}
        <button type="submit" disabled={busy}>
          Collega
        </button>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
      </form>
      {!showcase ? (
        <p>Nessun account collegato.</p>
      ) : (
        <>
          <p>
            {showcase.nickname}, livello {showcase.level}
          </p>
          <ul className="showcase-grid">
            {showcase.characters.map((c) => (
              <li key={c.id}>
                <button type="button" aria-current={c.id === openId ? 'true' : undefined} onClick={() => setOpenId(c.id === openId ? null : c.id)}>
                  <img src={toImgUrl(c.icon)} alt="" width={48} height={48} /> {c.name} Lv {c.level}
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
