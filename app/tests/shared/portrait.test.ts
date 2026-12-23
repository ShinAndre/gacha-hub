import { describe, expect, it } from 'vitest'
import { pictureCrop } from '../../src/shared/portrait'

describe('pictureCrop', () => {
  it('nothing is cut from a whole figure', () =>
    expect(pictureCrop('https://img.outerpedia.com/images/characters/full/IMG_2000020.webp')).toBe(
      'whole'
    ))
  it('knows the pictures with empty margins', () => {
    expect(pictureCrop('https://www.gacha.gg/img/brown-dust-2/dm/chars/60301-card.webp')).toBe(
      'bust'
    )
    expect(pictureCrop('https://www.gacha.gg/img/silver-palace/chars/rex-face.webp')).toBe('round')
    expect(pictureCrop('https://enka.network/ui/zzz/IconRoleCircle01.png')).toBe('round')
  })
  it('leaves the others as they are', () => {
    for (const url of [
      'https://www.gacha.gg/img/brown-dust-2/dm/chars/60301-face.webp',
      'https://www.gacha.gg/img/brown-dust-2/dm/chars/60301-standing.webp',
      'https://www.gacha.gg/img/silver-palace/chars/rex-card.webp',
      'https://www.gacha.gg/img/chaos-zero-nightmare/dm/chars/rin-face.webp',
      'https://enka.network/ui/zzz/IconRole01.png'
    ])
      expect(pictureCrop(url)).toBeUndefined()
  })
})
