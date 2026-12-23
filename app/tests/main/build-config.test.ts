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
    const limit = renderer.build?.assetsInlineLimit as (
      file: string,
      content: Buffer
    ) => boolean | undefined
    for (const file of ['/x/saira.woff2', '/x/saira.woff'])
      expect(limit(file, Buffer.alloc(10))).toBe(false)
    expect(limit('/x/lines.svg', Buffer.alloc(10))).toBeUndefined()
  })
})

describe('main process', () => {
  it('has every package it uses in the bundle: hundreds of separate files made the first start slow', () => {
    const { dependencies } = JSON.parse(
      readFileSync(join(__dirname, '../../package.json'), 'utf8')
    ) as {
      dependencies: Record<string, string>
    }
    const main = (config as { main: { build?: { externalizeDeps?: { exclude?: string[] } } } }).main
    const used = Object.keys(dependencies).filter((d) => !d.startsWith('@fontsource/'))
    expect([...(main.build?.externalizeDeps?.exclude ?? [])].sort()).toEqual(used.sort())
  })
})

describe('packaging', () => {
  const pkg = JSON.parse(readFileSync(join(__dirname, '../../package.json'), 'utf8')) as {
    name: string
    productName?: string
    scripts: Record<string, string>
  }
  it('cannot be sent to npm by accident', () => {
    expect(JSON.parse(readFileSync(join(__dirname, '../../package.json'), 'utf8'))).toMatchObject({
      private: true
    })
  })
  it('keeps the name the folder of the saved data is made of', () => {
    // Electron takes productName before name; "Gacha Hub" would be a third folder
    expect([pkg.name, pkg.productName]).toEqual(['gacha-hub', undefined])
  })
  it('makes a folder with a Windows program and publishes nowhere', () => {
    const yml = readFileSync(join(__dirname, '../../electron-builder.yml'), 'utf8')
    expect(yml).toMatch(/^ {2}target: dir$/m)
    expect(yml).toMatch(/^publish: null$/m)
    expect(pkg.scripts['build:win']).toMatch(/ --publish never$/)
    expect(yml).not.toMatch(/https?:|provider|^(mac|dmg|linux|appImage|nsis|snap):/m)
  })
})
