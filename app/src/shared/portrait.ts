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
 * `whole` is the opposite: a figure of any width, from head to foot, of which nothing may be cut.
 */
export function pictureCrop(url: string): 'bust' | 'round' | 'whole' | undefined {
  if (url.startsWith('https://img.outerpedia.com/images/characters/full/')) return 'whole'
  if (/\/brown-dust-2\/.*-card\.webp$/.test(url)) return 'bust'
  if (/\/silver-palace\/.*-face\.webp$|\/IconRoleCircle\w*\.png$/.test(url)) return 'round'
  return undefined
}
