import type { Settings } from '../main/settings'
import { isAnimated, themeFor, type AnimatedTheme } from './game-themes'

/** `--bg` of each theme: colour of the window until the page is drawn. */
export const THEME_BACKGROUND: Record<Settings['theme'], string> = {
  cinematico: '#100e1a',
  collezione: '#e9edf4',
  tattico: '#d6d8d2',
  astral: '#0b1022',
  jade: '#0f1a18',
  ruby: '#140b0f',
  express: '#0b0a1f',
  eridu: '#111111',
  rhodes: '#12181c',
  endfield: '#17181a',
  mephisto: '#120606',
  silver: '#1b232c',
  chaos: '#0b0613',
  solaris: '#061217',
  mirsha: '#0a0d24',
  chaldea: '#04123a'
}
/** The same of the light versions. */
export const LIGHT_BACKGROUND: Record<AnimatedTheme, string> = {
  express: '#f1edfa',
  eridu: '#f3f2ec',
  rhodes: '#e8eef1',
  endfield: '#e6e4db',
  mephisto: '#f4e8d4',
  silver: '#e4e9ed',
  chaos: '#f8eef6',
  solaris: '#eaf2ef',
  mirsha: '#eaf4fc',
  chaldea: '#eef2f8'
}

/** Colour of the window with these settings. */
export function backgroundOf(
  settings: Pick<Settings, 'theme' | 'followGame' | 'light' | 'lastGame'>
): string {
  const theme = themeFor(settings, settings.lastGame)
  return settings.light && isAnimated(theme) ? LIGHT_BACKGROUND[theme] : THEME_BACKGROUND[theme]
}
