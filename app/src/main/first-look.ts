import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { THEME_BACKGROUND } from '../shared/theme-background'
import type { Settings } from './settings'
import { oldFolders } from './user-data'

/**
 * Theme for the first moments of the window, before the settings are loaded, and whether it opens with the animation:
 * only a look, so a file that cannot be read gives the default ones.
 */
export function firstLook(settingsFile: string): Pick<Settings, 'theme' | 'intro'> {
  const look: Pick<Settings, 'theme' | 'intro'> = { theme: 'cinematico', intro: true }
  try {
    const files = [
      settingsFile,
      ...oldFolders(dirname(settingsFile)).map((d) => join(d, 'settings.json'))
    ]
    const file = files.find((f) => existsSync(f)) ?? settingsFile
    const { theme, intro } = JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>
    if (typeof intro === 'boolean') look.intro = intro
    if (typeof theme === 'string' && Object.hasOwn(THEME_BACKGROUND, theme))
      look.theme = theme as Settings['theme']
  } catch {
    // no settings yet, or not readable now
  }
  return look
}
