import type { Character } from './types'

const SRH_PORTRAIT =
  'https://raw.githubusercontent.com/Mar-7th/StarRailRes/master/image/character_portrait'

/** Remote URL of the large image: `portrait`, the one of StarRailRes for HSR, or `art`. */
export function portraitUrl(c: Character): string {
  return c.portrait ?? (c.game === 'hsr' ? `${SRH_PORTRAIT}/${c.id}.png` : c.art)
}

/**
 * What a picture leaves empty around the character: `round` is a circle with empty corners. The styles cut that part
 * away (data-crop).
 * `whole` is the opposite: a figure of any width, from head to foot, of which nothing may be cut. `poster` has the
 * character in its upper half, with words under it.
 */
export function pictureCrop(url: string): 'round' | 'whole' | 'poster' | undefined {
  if (url.startsWith('https://img.outerpedia.com/images/characters/full/')) return 'whole'
  if (url.startsWith('https://hw-media-cdn-mingchao.kurogame.com/')) return 'poster'
  if (/\/silver-palace\/.*-face\.webp$|\/IconRoleCircle\w*\.png$/.test(url)) return 'round'
  return undefined
}
