import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { pathInside } from '../../scripts/path-inside'

const root = resolve('fixtures')

describe('pathInside', () => {
  it.each(['a.html', 'hsr/a.html', 'hsr/../a.html', '..a.html'])('accepts %s', (rel) =>
    expect(pathInside(root, rel)).toBe(join(root, rel))
  )
  it.each(['../fixtures-old/a.html', '../a.html', '..', '.', '', 'hsr/../../src/a.ts'])(
    'refuses "%s"',
    (rel) => expect(() => pathInside(root, rel)).toThrow('outside')
  )
})
