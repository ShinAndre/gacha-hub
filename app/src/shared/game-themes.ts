import type { Settings } from '../main/settings'
import type { GameId } from './types'

type ThemeId = Settings['theme']

/** The animated themes: one for each game of the app, dark and light. */
export const GAME_THEMES = {
  hsr: 'express',
  zzz: 'eridu',
  ak: 'rhodes',
  ef: 'endfield',
  lc: 'mephisto',
  sp: 'silver',
  czn: 'chaos',
  ww: 'solaris',
  op: 'mirsha',
  fgo: 'chaldea'
} as const satisfies Partial<Record<GameId, ThemeId>>
export type AnimatedTheme = (typeof GAME_THEMES)[keyof typeof GAME_THEMES]

export const ANIMATED_THEMES: readonly AnimatedTheme[] = Object.values(GAME_THEMES)
export const isAnimated = (theme: ThemeId): theme is AnimatedTheme =>
  (ANIMATED_THEMES as readonly ThemeId[]).includes(theme)

/** The theme of a game; the games added by the person have none. */
export const themeOfGame = (game: GameId): AnimatedTheme | undefined =>
  (GAME_THEMES as Partial<Record<GameId, AnimatedTheme>>)[game]

/** What is on screen with this game: its own theme when they follow the games, else the one picked. */
export const themeFor = (
  { theme, followGame }: Pick<Settings, 'theme' | 'followGame'>,
  game: GameId
): ThemeId => (followGame && themeOfGame(game)) || theme
