import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import config from '../../electron.vite.config'

describe('fonts', () => {
  it('stay files: the content security policy does not allow fonts inside the styles', () => {
    const page = readFileSync(join(__dirname, '../../src/renderer/index.html'), 'utf8')
    expect(page).toContain("default-src 'self'")
    expect(page).not.toContain('font-src')
    const renderer = (config as { renderer: { build?: { assetsInlineLimit?: unknown } } }).renderer
    const limit = renderer.build?.assetsInlineLimit as (file: string, content: Buffer) => boolean | undefined
    for (const file of ['/x/saira.woff2', '/x/saira.woff']) expect(limit(file, Buffer.alloc(10))).toBe(false)
    expect(limit('/x/lines.svg', Buffer.alloc(10))).toBeUndefined()
  })
})
