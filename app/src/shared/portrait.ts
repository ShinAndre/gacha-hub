import type { Character } from './types'

const SRH_PORTRAIT = 'https://raw.githubusercontent.com/Mar-7th/StarRailRes/master/image/character_portrait'

/** Remote URL of the large full-height portrait (HSR: StarRailRes, prefetched at startup); other games fall back to `art`. */
export function portraitUrl(c: Character): string {
  return c.game === 'hsr' ? `${SRH_PORTRAIT}/${c.id}.png` : c.art
}
