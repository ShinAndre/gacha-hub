// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type {
  Build,
  Character,
  ShowcaseCharacter,
  SourceState,
  TierList
} from '../../src/shared/types'
import {
  DEFAULT_SETTINGS,
  loadSettings,
  validatePatch,
  type Settings
} from '../../src/main/settings'
import { parseGame8Build } from '../../src/main/providers/hsr/build-game8'
import { parseCharacters } from '../../src/main/providers/hsr/characters'
import { parseMihomo } from '../../src/main/providers/hsr/account-mihomo'
import { THEMES } from '../../src/renderer/src/themes'
import { portraitUrl } from '../../src/shared/portrait'
import { elementColor, onElementColor } from '../../src/shared/elements'
import { toImgUrl } from '../../src/shared/imgUrl'

const DARK = ['astral', 'jade', 'ruby'] as const
const LABELS = { astral: 'Astral', jade: 'Jade', ruby: 'Ruby' }

const fx = (n: string): string => readFileSync(join(__dirname, '../../fixtures/hsr', n), 'utf8')
const chars = parseCharacters(JSON.parse(fx('characters.json')))
const byName = (n: string): Character => chars.find((c) => c.name === n)!
const kafka = byName('Kafka')
const swan = byName('Black Swan')
const seele = byName('Seele')
const kafkaBuild = parseGame8Build(
  fx('game8-kafka.html'),
  '1005',
  'https://game8.co/games/Honkai-Star-Rail/archives/405755'
)
const worn = parseMihomo(JSON.parse(fx('mihomo-700000000.json')), '700000000').characters.find(
  (c) => c.id === '1005'
)!
const st = (over: Partial<SourceState> = {}): SourceState => ({
  providerId: 'hsr.build.game8',
  kind: 'build',
  label: 'Game8',
  state: 'fresh',
  fetchedAt: '2026-12-10T10:30:00.000Z',
  ...over
})

let hub: Record<string, ReturnType<typeof vi.fn>>
beforeEach(() => {
  hub = { openExternal: vi.fn(async () => {}) }
  vi.stubGlobal('hub', hub)
  window.hub = hub as unknown as typeof window.hub
  document.documentElement.removeAttribute('data-theme')
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('dark themes in the settings', () => {
  const openApp = async (): Promise<ReturnType<typeof vi.fn>> => {
    vi.resetModules()
    const setSettings = vi.fn(async (p: Partial<Settings>) => ({ ...DEFAULT_SETTINGS, ...p }))
    Object.assign(hub, {
      getSettings: vi.fn(async () => DEFAULT_SETTINGS),
      setSettings,
      refreshAll: vi.fn(async () => {}),
      getSources: vi.fn(async () => []),
      onSource: vi.fn(() => () => {}),
      getImageProgress: vi.fn(async () => null),
      listTracks: vi.fn(async () => []),
      getMusicDir: vi.fn(async () => ''),
      onImages: vi.fn(() => () => {}),
      getSourcesNotLoaded: vi.fn(async () => false),
      onSourcesNotLoaded: vi.fn(() => () => {}),
      getRefreshing: vi.fn(async () => false),
      onRefreshing: vi.fn(() => () => {}),
      onCleared: vi.fn(() => () => {}),
      getWaitingForOldSettings: vi.fn(async () => false),
      getCacheDir: vi.fn(async () => ''),
      getSavedBuild: vi.fn(async () => null),
      getBuild: vi.fn(async () => ({ state: st(), data: null })),
      getCosts: vi.fn(async () => ({ state: st(), data: null }))
    })
    const { default: App } = await import('../../src/renderer/src/App')
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: 'Settings' }))
    return setSettings
  }

  it.each(DARK)('choosing %s sets data-theme and saves it', async (theme) => {
    const setSettings = await openApp()
    fireEvent.click(await screen.findByRole('radio', { name: LABELS[theme] }))
    await waitFor(() => expect(document.documentElement.dataset.theme).toBe(theme))
    await waitFor(() => expect(setSettings).toHaveBeenCalledWith({ theme, followGame: false }))
    expect(screen.getByRole<HTMLInputElement>('radio', { name: LABELS[theme] }).checked).toBe(true)
  })

  it('offers the themes, the animated ones after the others', async () => {
    await openApp()
    expect(
      (await screen.findAllByRole('radio')).map((r) => r.closest('label')!.lastChild!.textContent)
    ).toEqual([
      'Cinematic',
      'Collection',
      'Tactical',
      'Astral',
      'Jade',
      'Ruby',
      'Astral Express',
      'New Eridu',
      'Rhodes Island',
      'Endfield',
      'Mephistopheles',
      'Silver Fog',
      'Chaos',
      'Solaris-3',
      'Mirsha',
      'Chaldea'
    ])
  })

  const load = async (theme: string): Promise<Settings> => {
    const dir = mkdtempSync(join(tmpdir(), 'gh-theme-'))
    try {
      const file = join(dir, 'settings.json')
      writeFileSync(
        file,
        JSON.stringify({
          ...DEFAULT_SETTINGS,
          theme,
          uid: { hsr: '700000000' },
          owned: { hsr: ['1005'] }
        })
      )
      return await loadSettings(file)
    } finally {
      rmSync(dir, { recursive: true, force: true, maxRetries: 5 })
    }
  }

  it.each([...DARK, 'cinematico', 'collezione', 'tattico'] as const)(
    'a saved %s passes the schema',
    async (theme) => {
      expect(validatePatch({ theme })).toEqual({ theme })
      expect((await load(theme)).theme).toBe(theme)
    }
  )

  it('an unknown saved theme falls back without losing the account and the owned characters', async () => {
    expect(await load('videoteca')).toEqual({
      ...DEFAULT_SETTINGS,
      uid: { hsr: '700000000' },
      owned: { hsr: ['1005'] }
    })
  })
})

interface Over {
  character?: Character
  build?: Build | null
  buildState?: SourceState | null
  owned?: Set<string>
  showcase?: ShowcaseCharacter
  onToggleOwned?: () => void
}

describe.each(DARK)('%s views', (theme) => {
  const { CharacterGrid, CharacterDetail, TierListView } = THEMES[theme]?.views ?? {}
  const element = (over: Over = {}): React.JSX.Element => {
    const ownedSet = over.owned ?? new Set<string>()
    const character = over.character ?? kafka
    return (
      <CharacterDetail
        character={character}
        build={over.build === undefined ? kafkaBuild : over.build}
        buildState={over.buildState === undefined ? st() : over.buildState}
        owned={ownedSet.has(character.id)}
        onToggleOwned={over.onToggleOwned ?? (() => {})}
        showcase={over.showcase}
        characters={chars}
        ownedSet={ownedSet}
        onOpen={() => {}}
      />
    )
  }
  const region = (name: string): ReturnType<typeof within> =>
    within(screen.getByRole('region', { name }))

  it('shows the build of Kafka and follows the selected variant', () => {
    render(element())
    expect(screen.getByRole('heading', { level: 2, name: 'Kafka' })).toBeTruthy()
    const build = region('Recommended build')
    expect(build.getAllByText('Patience Is All You Need').length).toBeGreaterThan(0)
    expect(build.queryByText('Revelry by the Sea')).toBeNull()
    fireEvent.click(build.getByRole('button', { name: 'DoT DPS' }))
    expect(build.getByText('Revelry by the Sea')).toBeTruthy()
  })

  it('build error: short reason, raw text only as tooltip, link to the source', () => {
    const raw = 'Could not update the build from Game8: HTTP 404 for https://game8.co/x'
    render(
      element({
        build: null,
        buildState: st({ state: 'error', error: raw, errorCode: 'not-found' })
      })
    )
    expect(screen.getByText('Build unavailable')).toBeTruthy()
    expect(screen.getByText('No build found at the source').getAttribute('title')).toBe(raw)
    expect(screen.queryByText(raw)).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /Open the source/ }))
    expect(hub.openExternal).toHaveBeenCalledWith(
      'https://game8.co/games/Honkai-Star-Rail/archives/633162'
    )
  })

  it('build null without state is still loading', () => {
    render(element({ build: null, buildState: null }))
    expect(screen.getByText('Loading build…')).toBeTruthy()
  })

  it('teams say "You can build it" or list who is missing', () => {
    const teams = [
      { name: 'Full', members: ['Kafka', 'Black Swan'] },
      { name: 'Short', members: ['Kafka', 'Seele', 'Nobody Real'] }
    ]
    render(element({ build: { ...kafkaBuild, teams }, owned: new Set([kafka.id, swan.id]) }))
    expect(screen.getByText('You can build it')).toBeTruthy()
    expect(screen.getByText('Missing: Seele, Nobody Real')).toBeTruthy()
    expect(screen.getByText('Nobody Real')).toBeTruthy()
  })

  it('shows level, sets, light cone, stats, relics and traces from the showcase', () => {
    render(element({ showcase: worn }))
    expect(screen.getByText(`Level ${worn.level}, Eidolon ${worn.rank}`)).toBeTruthy()
    for (const s of worn.sets) expect(screen.getByText(`${s.name} (${s.num})`)).toBeTruthy()
    const own = region('Your equipment')
    expect(own.getByText(worn.lightCone!.name)).toBeTruthy()
    expect(own.getByText('13.7%')).toBeTruthy()
    for (const title of ['Light cone', 'Final stats', 'Relics', 'Traces'])
      expect(own.getByRole('heading', { level: 3, name: title })).toBeTruthy()
  })

  it('fields the source or the showcase leaves out say so', () => {
    const empty: Build = {
      ...kafkaBuild,
      variants: [],
      weapons: [],
      sets: [],
      planars: [],
      mainStats: {},
      subStats: [],
      skillPriority: null,
      teams: []
    }
    render(element({ build: empty }))
    // light cone, relic sets, ornament sets, main stats, substats, traces, teams
    expect(screen.getAllByText('not listed by the source')).toHaveLength(7)
    cleanup()
    render(
      element({
        showcase: { ...worn, lightCone: null, sets: [], relics: [], finalStats: [], skills: [] },
        build: null
      })
    )
    expect(region('Your equipment').getAllByText('not listed by the source')).toHaveLength(4)
    expect(screen.getAllByText('not listed by the source')).toHaveLength(5)
  })

  it('opening another character resets variant, portrait and focus', () => {
    const { rerender } = render(element())
    const variant = (name: string): HTMLElement =>
      region('Recommended build').getByRole('button', { name })
    expect(document.activeElement).toBe(screen.getByRole('heading', { level: 2, name: 'Kafka' }))
    fireEvent.click(variant('DoT DPS'))
    const portrait = screen.getByAltText('Portrait of Kafka')
    fireEvent.error(portrait)
    expect(portrait.getAttribute('src')).toBe(toImgUrl(kafka.art))
    rerender(element({ character: swan }))
    expect(variant('DoT DPS').getAttribute('aria-pressed')).toBe('false')
    expect(screen.getByAltText('Portrait of Black Swan').getAttribute('src')).toBe(
      toImgUrl(portraitUrl(swan))
    )
    expect(document.activeElement).toBe(
      screen.getByRole('heading', { level: 2, name: 'Black Swan' })
    )
  })

  it('"Owned" keeps its label and reports its state', () => {
    const onToggleOwned = vi.fn()
    const { rerender } = render(element({ onToggleOwned }))
    const own = (): HTMLElement => screen.getByRole('button', { name: 'Owned' })
    expect(own().getAttribute('aria-pressed')).toBe('false')
    fireEvent.click(own())
    expect(onToggleOwned).toHaveBeenCalledOnce()
    rerender(element({ owned: new Set([kafka.id]) }))
    expect(own().getAttribute('aria-pressed')).toBe('true')
  })

  it('the element colour comes from the element map', () => {
    const { container } = render(element())
    const style = container.querySelector('article')!.style
    expect(style.getPropertyValue('--el')).toBe(elementColor(kafka.element))
    expect(style.getPropertyValue('--on-el')).toBe(onElementColor(kafka.element))
    expect(screen.getByRole('img', { name: '5 stars' })).toBeTruthy()
  })

  it('grid: rarity as a count of marks, not-owned characters named and marked, opens on click', () => {
    const onOpen = vi.fn()
    render(<CharacterGrid characters={[kafka, swan]} owned={new Set([kafka.id])} onOpen={onOpen} />)
    const has = screen.getByRole('button', { name: 'Kafka' })
    const not = screen.getByRole('button', { name: 'Black Swan, not owned' })
    expect(has.classList.contains('not-owned')).toBe(false)
    expect(not.classList.contains('not-owned')).toBe(true)
    expect(has.querySelector('.art-card-rarity')!.textContent).toHaveLength(kafka.rarity)
    fireEvent.click(not)
    expect(onOpen).toHaveBeenCalledWith(swan.id)
  })

  it('tier list: source switch, disagreements, "Other" and "Not rated yet"', () => {
    const list = (
      source: string,
      kafkaTier: string,
      extra: TierList['modes'][0]['entries'] = []
    ): TierList => ({
      source,
      sourceUrl: 'https://x.test/t',
      sourceUpdated: '2026-12-01T00:00:00.000Z',
      modes: [
        {
          mode: 'Overall',
          tiers: ['SS', 'S', 'A', 'B', 'C'],
          entries: [
            { characterId: kafka.id, sourceName: 'Kafka', tier: kafkaTier },
            { characterId: swan.id, sourceName: 'Black Swan', tier: 'S' },
            ...extra
          ]
        }
      ]
    })
    const onOpen = vi.fn()
    render(
      <TierListView
        tiers={[
          list('Game8', 'SS', [{ characterId: null, sourceName: 'Mystery', tier: 'T0' }]),
          list('Beebom', 'B')
        ]}
        sources={[
          st({ kind: 'tier' }),
          st({ providerId: 'hsr.tier.beebom', kind: 'tier', label: 'Beebom' })
        ]}
        characters={[kafka, swan, seele]}
        owned={new Set([kafka.id])}
        onOpen={onOpen}
      />
    )
    expect(region('Tier SS').getByRole('button', { name: 'Kafka, Beebom: B' })).toBeTruthy()
    expect(screen.queryByText('Beebom: S')).toBeNull()
    expect(region('Tier Other').getByText('Mystery')).toBeTruthy()
    expect(region('Not rated yet').getByRole('button', { name: 'Seele, not owned' })).toBeTruthy()
    expect(screen.getByText(/Source updated on 01\/12\/2026/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Beebom' }))
    expect(region('Tier B').getByText('Kafka')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /^Black Swan/ }))
    expect(onOpen).toHaveBeenCalledWith(swan.id)
  })
})

describe('traits of each dark theme', () => {
  const cards = (
    theme: (typeof DARK)[number]
  ): { has: DOMTokenList; not: DOMTokenList; rarity: string | null } => {
    const { CharacterGrid } = THEMES[theme].views
    render(
      <CharacterGrid characters={[kafka, swan]} owned={new Set([kafka.id])} onOpen={() => {}} />
    )
    const has = screen.getByRole('button', { name: 'Kafka' })
    return {
      has: has.classList,
      not: screen.getByRole('button', { name: 'Black Swan, not owned' }).classList,
      rarity: has.querySelector('.art-card-rarity')!.textContent
    }
  }

  it('Ruby: dashed border on not-owned characters, rarity as diamonds', () => {
    const { has, not, rarity } = cards('ruby')
    expect(not.contains('ruby-dashed')).toBe(true)
    expect(has.contains('ruby-dashed')).toBe(false)
    expect(rarity).toBe('◆◆◆◆◆')
  })

  it('Jade: jade line on owned characters', () => {
    const { has, not } = cards('jade')
    expect(has.contains('jade-line')).toBe(true)
    expect(not.contains('jade-line')).toBe(false)
  })

  it('Astral: gold line on owned characters', () => {
    const { has, not } = cards('astral')
    expect(has.contains('astral-line')).toBe(true)
    expect(not.contains('astral-line')).toBe(false)
  })
})
