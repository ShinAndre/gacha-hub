import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { isAddedId } from '../shared/added-id'
import { GAMES } from '../shared/games'
import type { GameId } from '../shared/types'
import { THEME_BACKGROUND } from '../shared/theme-background'
import type { Settings } from './settings'
import { oldFolders } from './user-data'

type FirstLook = Pick<
  Settings,
  'theme' | 'followGame' | 'light' | 'lastGame' | 'intro' | 'introVoice'
>

/**
 * Theme for the first moments of the window, before the settings are loaded, and whether it opens with the animation
 * and its voice:
 * only a look, so a file that cannot be read gives the default ones.
 */
export function firstLook(settingsFile: string): FirstLook {
  try {
    const files = [
      settingsFile,
      ...oldFolders(dirname(settingsFile)).map((d) => join(d, 'settings.json'))
    ]
    return lookOf(readFileSync(files.find((f) => existsSync(f)) ?? settingsFile, 'utf8'))
  } catch {
    return lookOf('')
  }
}

/** The same from the text of the file. */
export function lookOf(text: string): FirstLook {
  const look: FirstLook = {
    theme: 'cinematico',
    followGame: true,
    light: false,
    lastGame: 'hsr',
    intro: true,
    introVoice: true
  }
  try {
    const saved = JSON.parse(text) as Record<string, unknown>
    for (const k of ['followGame', 'light', 'intro', 'introVoice'] as const) {
      const value = saved[k]
      if (typeof value === 'boolean') look[k] = value
    }
    const { theme, lastGame } = saved
    if (GAMES.some((g) => g.id === lastGame) || isAddedId(lastGame))
      look.lastGame = lastGame as GameId
    if (typeof theme === 'string' && Object.hasOwn(THEME_BACKGROUND, theme))
      look.theme = theme as Settings['theme']
  } catch {
    // no settings yet, or not readable now
  }
  return look
}
