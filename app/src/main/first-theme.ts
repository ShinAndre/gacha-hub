import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { THEME_BACKGROUND } from '../shared/theme-background'
import type { Settings } from './settings'
import { oldFolders } from './user-data'

/**
 * Theme for the first moments of the window, before the settings are loaded: only a look, so a file that
 * cannot be read gives the default one.
 */
export function firstTheme(settingsFile: string): Settings['theme'] {
  try {
    const files = [
      settingsFile,
      ...oldFolders(dirname(settingsFile)).map((d) => join(d, 'settings.json'))
    ]
    const file = files.find((f) => existsSync(f)) ?? settingsFile
    const { theme } = JSON.parse(readFileSync(file, 'utf8')) as { theme?: unknown }
    if (typeof theme === 'string' && Object.hasOwn(THEME_BACKGROUND, theme))
      return theme as Settings['theme']
  } catch {
    // no settings yet, or not readable now
  }
  return 'cinematico'
}
