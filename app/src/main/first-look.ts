import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { THEME_BACKGROUND } from '../shared/theme-background'
import type { Settings } from './settings'
import { oldFolders } from './user-data'

type FirstLook = Pick<Settings, 'theme' | 'intro' | 'introVoice'>

/**
 * Theme for the first moments of the window, before the settings are loaded, and whether it opens with the animation
 * and its voice:
 * only a look, so a file that cannot be read gives the default ones.
 */
export function firstLook(settingsFile: string): FirstLook {
  const look: FirstLook = { theme: 'cinematico', intro: true, introVoice: true }
  try {
    const files = [
      settingsFile,
      ...oldFolders(dirname(settingsFile)).map((d) => join(d, 'settings.json'))
    ]
    const file = files.find((f) => existsSync(f)) ?? settingsFile
    const { theme, intro, introVoice } = JSON.parse(readFileSync(file, 'utf8')) as Record<
      string,
      unknown
    >
    if (typeof intro === 'boolean') look.intro = intro
    if (typeof introVoice === 'boolean') look.introVoice = introVoice
    if (typeof theme === 'string' && Object.hasOwn(THEME_BACKGROUND, theme))
      look.theme = theme as Settings['theme']
  } catch {
    // no settings yet, or not readable now
  }
  return look
}
