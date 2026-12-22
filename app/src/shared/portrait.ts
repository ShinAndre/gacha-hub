import type { Character } from './types'

const SRH_PORTRAIT = 'https://raw.githubusercontent.com/Mar-7th/StarRailRes/master/image/character_portrait'

/** Remote URL of the large image: `portrait`, the one of StarRailRes for HSR, or `art`. */
export function portraitUrl(c: Character): string {
  return c.portrait ?? (c.game === 'hsr' ? `${SRH_PORTRAIT}/${c.id}.png` : c.art)
}
