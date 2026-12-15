import type { GameId } from './types'

export const GAMES: { id: GameId; name: string; color: string; implemented: boolean }[] = [
  { id: 'hsr', name: 'Honkai Star Rail', color: '#8b7cf6', implemented: true },
  { id: 'zzz', name: 'Zenless Zone Zero', color: '#f2c94c', implemented: false },
  { id: 'ak', name: 'Arknights', color: '#5bc0de', implemented: false },
  { id: 'ef', name: 'Arknights: Endfield', color: '#e8e2cf', implemented: false },
  { id: 'bd2', name: 'Browndust 2', color: '#e07a5f', implemented: false },
  { id: 'sp', name: 'Silver Palace', color: '#c9d1d9', implemented: false },
  { id: 'czn', name: 'Chaos Zero Nightmare', color: '#d46a9f', implemented: false }
]
