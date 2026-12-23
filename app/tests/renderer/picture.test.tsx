// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { Portrait } from '../../src/renderer/src/components/DetailParts'
import { Picture } from '../../src/renderer/src/components/Picture'
import { toImgUrl } from '../../src/shared/imgUrl'

afterEach(cleanup)
const card = 'https://www.gacha.gg/img/brown-dust-2/dm/chars/60301-card.webp'
const standing = card.replace('card', 'standing')

describe('pictures with empty margins', () => {
  it('a list picture says how to cut it, by the shape of its place', () => {
    render(
      <>
        <Picture url={card} shape="face" alt="face" />
        <Picture url={card} shape="card" alt="card" />
        <Picture url={standing} shape="card" alt="other" />
      </>
    )
    expect(screen.getByAltText('face').dataset.crop).toBe('bust-face')
    expect(screen.getByAltText('card').dataset.crop).toBe('bust-card')
    expect(screen.getByAltText('other').dataset.crop).toBeUndefined()
  })
  it('a missing whole figure gives way to the card, cut like the cards of the list', () => {
    render(
      <Portrait
        character={{
          id: '603',
          game: 'bd2',
          name: 'Alec',
          rarity: 5,
          icon: card,
          art: card,
          portrait: standing
        }}
      />
    )
    const img = screen.getByAltText('Portrait of Alec')
    expect(img.dataset.crop).toBeUndefined()
    fireEvent.error(img)
    expect(img.getAttribute('src')).toBe(toImgUrl(card))
    expect(img.dataset.crop).toBe('bust-card')
  })
})
