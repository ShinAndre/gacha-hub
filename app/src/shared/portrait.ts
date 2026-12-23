import type { Character } from './types'

const SRH_PORTRAIT =
  'https://raw.githubusercontent.com/Mar-7th/StarRailRes/master/image/character_portrait'

/** Remote URL of the large image: `portrait`, the one of StarRailRes for HSR, or `art`. */
export function portraitUrl(c: Character): string {
  return c.portrait ?? (c.game === 'hsr' ? `${SRH_PORTRAIT}/${c.id}.png` : c.art)
}

/**
 * What a picture leaves empty around the character: `bust` has an empty upper third and margins at the sides,
 * `round` is a circle with empty corners. The styles cut that part away (data-crop).
 */
export function pictureCrop(url: string): 'bust' | 'round' | undefined {
  if (/\/brown-dust-2\/.*-card\.webp$/.test(url)) return 'bust'
  if (/\/silver-palace\/.*-face\.webp$|\/IconRoleCircle\w*\.png$/.test(url)) return 'round'
  return undefined
}
