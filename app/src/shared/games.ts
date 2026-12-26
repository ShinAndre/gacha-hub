import type { GameId } from './types'

export const GAMES: { id: GameId; name: string; color: string; implemented: boolean }[] = [
  { id: 'hsr', name: 'Honkai Star Rail', color: '#8b7cf6', implemented: true },
  { id: 'zzz', name: 'Zenless Zone Zero', color: '#f2c94c', implemented: true },
  { id: 'ak', name: 'Arknights', color: '#5bc0de', implemented: true },
  { id: 'ef', name: 'Arknights: Endfield', color: '#e8e2cf', implemented: true },
  { id: 'lc', name: 'Limbus Company', color: '#d9a521', implemented: true },
  { id: 'sp', name: 'Silver Palace', color: '#c9d1d9', implemented: true },
  { id: 'czn', name: 'Chaos Zero Nightmare', color: '#d46a9f', implemented: true },
  { id: 'ww', name: 'Wuthering Waves', color: '#58c4c0', implemented: true },
  { id: 'op', name: 'OUTERPLANE', color: '#e8895a', implemented: true },
  { id: 'fgo', name: 'Fate/Grand Order', color: '#5a9be8', implemented: true }
]
