import { useEffect, useRef, useState } from 'react'
import type { SettingsPatch } from '../../../main/settings'
import { updateSettings } from '../store'

/** Changes come one after the other: they are saved once they stop. */
const SAVE_AFTER = 600

/** The pair of builds: the changes made now, those saved, or a beginning. */
export function usePair<T>(
  saved: T | undefined,
  start: T,
  toSave: (pair: T) => SettingsPatch
): [T, (change: (pair: T) => T) => void] {
  const [changed, setChanged] = useState<T | null>(null)
  const pair = changed ?? saved ?? start
  const waiting = useRef<T | null>(null)
  const save = useRef(() => {})
  useEffect(() => {
    save.current = () => {
      const now = waiting.current
      waiting.current = null
      if (now) void updateSettings(toSave(now))
    }
  })
  useEffect(() => {
    if (!changed) return
    waiting.current = changed
    const timer = setTimeout(() => save.current(), SAVE_AFTER)
    return () => clearTimeout(timer)
  }, [changed])
  // the last ones too, when the page is left at once
  useEffect(() => () => save.current(), [])
  return [pair, (change) => setChanged((cur) => change(cur ?? pair))]
}
