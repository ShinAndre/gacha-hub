// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { Portrait } from '../../src/renderer/src/components/DetailParts'
import { Picture } from '../../src/renderer/src/components/Picture'
import { toImgUrl } from '../../src/shared/imgUrl'

afterEach(cleanup)
const face = 'https://www.gacha.gg/img/silver-palace/chars/rex-face.webp'
const card = 'https://www.gacha.gg/img/limbus-company/dm/id/thumb/10216.webp'
const whole = card.replace('thumb', 'info')

describe('pictures with empty margins', () => {
  it('a list picture says how to cut it, by the shape of its place', () => {
    render(
      <>
        <Picture url={face} shape="face" alt="face" />
        <Picture url={face} shape="card" alt="card" />
        <Picture url={card} shape="card" alt="other" />
      </>
    )
    expect(screen.getByAltText('face').dataset.crop).toBe('round-face')
    expect(screen.getByAltText('card').dataset.crop).toBe('round-card')
    expect(screen.getByAltText('other').dataset.crop).toBeUndefined()
  })
  it('a missing whole figure gives way to the picture of the list', () => {
    render(
      <Portrait
        character={{
          id: 'rex',
          game: 'sp',
          name: 'Rex',
          rarity: 5,
          icon: face,
          art: face,
          portrait: whole
        }}
      />
    )
    const img = screen.getByAltText('Portrait of Rex')
    expect(img.dataset.crop).toBeUndefined()
    fireEvent.error(img)
    expect(img.getAttribute('src')).toBe(toImgUrl(face))
    expect(img.dataset.crop).toBe('round-card')
  })
})
