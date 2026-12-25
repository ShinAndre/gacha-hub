import { useEffect, useEffectEvent, useRef } from 'react'
import type { Settings } from '../../../main/settings'
import { isAnimated } from '../../../shared/game-themes'
import { previewTheme } from '../store'
import { THEMES } from '../themes'

type ThemeId = Settings['theme']

/** The arrow keys select every theme they pass: each is shown at once, and only the one they stop on is saved. */
const SETTLE = 500

export function ThemePicker({
  shown,
  light,
  onSave
}: {
  shown: ThemeId
  /** the animated themes are in their light version */
  light: boolean
  onSave: (t: ThemeId) => void
}): React.JSX.Element {
  const pending = useRef<ThemeId | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const settle = (): void => {
    clearTimeout(timer.current)
    const t = pending.current
    pending.current = null
    if (t !== null) onSave(t)
  }
  const choose = (t: ThemeId): void => {
    pending.current = t
    previewTheme(t)
    clearTimeout(timer.current)
    timer.current = setTimeout(settle, SETTLE)
  }
  const leave = useEffectEvent(settle)
  useEffect(() => {
    const onLeave = (): void => leave()
    window.addEventListener('pagehide', onLeave)
    return () => {
      window.removeEventListener('pagehide', onLeave)
      onLeave()
    }
  }, [])
  return (
    <div
      className="theme-picker"
      role="radiogroup"
      aria-labelledby="theme-heading"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) settle()
      }}
    >
      {(Object.keys(THEMES) as ThemeId[]).map((t) => (
        <label key={t} className="theme-option">
          <span
            className="theme-swatch"
            data-theme={t}
            data-light={light && isAnimated(t) ? '' : undefined}
            aria-hidden="true"
          >
            <span className="theme-swatch-side" />
            <span className="theme-swatch-text">Aa</span>
          </span>
          <input
            type="radio"
            name="theme"
            value={t}
            checked={shown === t}
            onChange={() => choose(t)}
          />
          {THEMES[t].label}
        </label>
      ))}
    </div>
  )
}
