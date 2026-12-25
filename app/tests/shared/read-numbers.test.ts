import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { readKills, readPoints, type Grey } from '../../src/shared/read-numbers'

type Saved = { w: number; h: number; px: string }
/** The counters of a stage played at 1920x1080: paused, with the map behind them moving, and screens without them. */
const pictures = JSON.parse(
  readFileSync(join(__dirname, '../../fixtures/ak/numbers.json'), 'utf8')
) as { points: string | null; kills: string | null; dp: Saved; top: Saved }[]
const grey = ({ w, h, px }: Saved): Grey => ({ w, h, px: Buffer.from(px, 'base64') })

describe('the numbers of the game', () => {
  it.each(pictures)('reads $kills defeated and $points points', ({ points, kills, dp, top }) => {
    const seen = readKills(grey(top), 22)
    expect(seen && `${seen.kills}/${seen.total}`).toBe(kills)
    expect(readPoints(grey(dp), 44)).toBe(points === null ? null : Number(points))
  })
  it('says nothing about an empty picture, or half a digit', () => {
    const px = new Uint8Array(100 * 63)
    expect(readPoints({ w: 100, h: 63, px }, 44)).toBeNull()
    const cut = pictures.find((p) => p.points === '44') as (typeof pictures)[0]
    const half = grey(cut.dp)
    for (let i = 0; i < half.px.length; i++) if (Math.floor(i / half.w) > 30) half.px[i] = 40
    expect(readPoints(half, 44)).toBeNull()
  })
})
