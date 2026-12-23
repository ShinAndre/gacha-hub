// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type {
  Build,
  Character,
  ShowcaseCharacter,
  SourceState,
  TierList
} from '../../src/shared/types'
import { parseGame8Build } from '../../src/main/providers/hsr/build-game8'
import { parseCharacters } from '../../src/main/providers/hsr/characters'
import { parseMihomo } from '../../src/main/providers/hsr/account-mihomo'
import { THEMES } from '../../src/renderer/src/themes'
import { portraitUrl } from '../../src/shared/portrait'
import { elementColor, onElementColor } from '../../src/shared/elements'
import { toImgUrl } from '../../src/shared/imgUrl'
import { STAT_MAX, statShare } from '../../src/renderer/src/themes/tattico/statMax'

const { CharacterGrid, CharacterDetail, TierListView } = THEMES.tattico.views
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
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

interface Over {
  character?: Character
  build?: Build | null
  buildState?: SourceState | null
  owned?: Set<string>
  showcase?: ShowcaseCharacter
  onOpen?: (id: string) => void
  onToggleOwned?: () => void
}
function element(over: Over = {}): React.JSX.Element {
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
      onOpen={over.onOpen ?? (() => {})}
    />
  )
}
const detail = (over: Over = {}): ReturnType<typeof render> => render(element(over))

describe('tattico CharacterDetail', () => {
  it('shows the build of Kafka', () => {
    detail()
    expect(screen.getByRole('heading', { level: 2, name: 'Kafka' })).toBeTruthy()
    expect(screen.getAllByText('Patience Is All You Need').length).toBeGreaterThan(0)
  })

  it('build null with error: "Build unavailable", short reason, raw error as tooltip, link to the source', () => {
    const raw = 'Could not update the build from Game8: HTTP 404 for https://game8.co/x'
    detail({ build: null, buildState: st({ state: 'error', error: raw, errorCode: 'not-found' }) })
    expect(screen.getByText('Build unavailable')).toBeTruthy()
    expect(screen.getByText('No build found at the source').getAttribute('title')).toBe(raw)
    expect(screen.queryByText(raw)).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /Open the source/ }))
    expect(hub.openExternal).toHaveBeenCalledWith(
      'https://game8.co/games/Honkai-Star-Rail/archives/633162'
    )
  })

  it('build null without state is still loading', () => {
    detail({ build: null, buildState: null })
    expect(screen.getByText('Loading build…')).toBeTruthy()
  })

  it('a team with every member owned says "You can build it"', () => {
    const team = { name: 'DoT', members: ['Kafka', 'Black Swan'] }
    detail({ build: { ...kafkaBuild, teams: [team] }, owned: new Set([kafka.id, swan.id]) })
    expect(screen.getByText('You can build it')).toBeTruthy()
  })

  it('a team with missing members lists them after "Missing:"', () => {
    const team = { name: 'DoT', members: ['Kafka', 'Black Swan', 'Nobody Real'] }
    detail({ build: { ...kafkaBuild, teams: [team] }, owned: new Set([kafka.id]) })
    expect(screen.getByText('Missing: Black Swan, Nobody Real')).toBeTruthy()
    expect(screen.getByText('Nobody Real')).toBeTruthy()
  })

  it('the recommended build follows the selected variant', () => {
    detail()
    const build = within(screen.getByRole('region', { name: 'Recommended build' }))
    expect(build.queryByText('Revelry by the Sea')).toBeNull()
    fireEvent.click(build.getByRole('button', { name: 'DoT DPS' }))
    expect(build.getByRole('button', { name: 'DoT DPS' }).getAttribute('aria-pressed')).toBe('true')
    expect(build.getByText('Revelry by the Sea')).toBeTruthy()
  })

  it('shows light cone, active sets, relics, traces and level from the showcase', () => {
    detail({ showcase: worn })
    const box = (name: string): ReturnType<typeof within> =>
      within(screen.getByRole('region', { name }))
    expect(box('Equipment').getByText(worn.lightCone!.name)).toBeTruthy()
    for (const s of worn.sets)
      expect(box('Equipment').getByText(`${s.name} (${s.num})`)).toBeTruthy()
    expect(box('Relics').getAllByRole('listitem')).toHaveLength(worn.relics.length)
    expect(
      box('Relics').getAllByText(`${worn.relics[0].main.name} ${worn.relics[0].main.display}`)
        .length
    ).toBeGreaterThan(0)
    expect(box('Traces').getAllByRole('listitem')).toHaveLength(worn.skills.length)
    expect(screen.getByText(`Level ${worn.level}, Eidolon ${worn.rank}`)).toBeTruthy()
  })

  it('equipment without light cone, sets, relics, substats, stats or traces says so', () => {
    const bare = { ...worn, lightCone: null, sets: [], relics: [], finalStats: [], skills: [] }
    const { rerender } = detail({ showcase: bare })
    const count = (name: string): number =>
      within(screen.getByRole('region', { name })).getAllByText('not listed by the source').length
    expect(['Equipment', 'Final stats', 'Relics', 'Traces'].map(count)).toEqual([2, 1, 1, 1])
    rerender(element({ showcase: { ...worn, relics: [{ ...worn.relics[0], subs: [] }] } }))
    expect(count('Relics')).toBe(1)
  })

  it('missing fields say "not listed by the source"', () => {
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
    detail({ build: empty })
    // light cone, relic sets, ornament sets, main stats, substats, traces, teams
    expect(screen.getAllByText('not listed by the source')).toHaveLength(7)
  })

  it('order as in the prototype: equipment and stats, then relics; build and teams follow', () => {
    detail({ showcase: worn })
    const order = (): (string | null)[] =>
      screen.getAllByRole('region').map((s) => s.getAttribute('aria-label'))
    expect(order()).toEqual([
      'Equipment',
      'Final stats',
      'Recommended build',
      'Relics',
      'Traces',
      'Recommended teams'
    ])
    cleanup()
    detail()
    expect(order()).toEqual(['Recommended build', 'Recommended teams'])
  })

  it('the equipment note lists the recommended sets and warns about a different set', () => {
    const text = 'Different set from the recommended build'
    const withSets = (sets: string[]): Build => ({
      ...kafkaBuild,
      variants: kafkaBuild.variants.map((v) => ({ ...v, sets }))
    })
    const equipment = (): ReturnType<typeof within> =>
      within(screen.getByRole('region', { name: 'Equipment' }))
    detail({ showcase: worn, build: withSets(['Another Set']) })
    expect(equipment().getByText('Another Set + Lushaka, the Sunken Seas')).toBeTruthy()
    expect(equipment().getByText(text)).toBeTruthy()
    cleanup()
    detail({ showcase: worn, build: withSets([worn.sets[0].name]) })
    expect(screen.queryByText(text)).toBeNull()
  })

  it('stat bars: 13.7% of CRIT Rate is 13.7% wide, the value is text and the bar is decorative', () => {
    detail({ showcase: worn })
    const row = (name: string): HTMLElement => screen.getByText(name).closest('li')!
    const crit = row('CRIT Rate')
    expect(within(crit).getByText('13.7%')).toBeTruthy()
    const bar = crit.querySelector<HTMLElement>('.tact-track > span')!
    expect(bar.style.width).toBe('13.7%')
    expect(bar.closest('[aria-hidden="true"]')).toBeTruthy()
    // totals: the "Base" of the first addend is dropped, as in the prototype
    expect(within(row('ATK')).getByText('3556')).toBeTruthy()
  })

  it('a stat without a known maximum shows its value and no bar', () => {
    detail({ showcase: worn })
    const row = screen.getByText('Lightning DMG Boost').closest('li')!
    expect(within(row).getByText('10.0%')).toBeTruthy()
    expect(row.querySelector('.tact-track')).toBeNull()
  })

  it('focuses the name when a character opens, not when its data refreshes', () => {
    const { rerender } = detail({ build: null, buildState: null })
    const heading = screen.getByRole('heading', { level: 2, name: 'Kafka' })
    expect(heading.getAttribute('tabindex')).toBe('-1')
    expect(document.activeElement).toBe(heading)
    const own = screen.getByRole('button', { name: 'Owned' })
    own.focus()
    rerender(element({ showcase: worn, owned: new Set([kafka.id]) }))
    expect(document.activeElement).toBe(own)
    rerender(element({ character: swan }))
    expect(document.activeElement).toBe(
      screen.getByRole('heading', { level: 2, name: 'Black Swan' })
    )
  })

  it('starts from the top of the page when a character opens', () => {
    const main = document.body.appendChild(document.createElement('main'))
    main.scrollTop = 500
    render(element(), { container: main })
    expect(main.scrollTop).toBe(0)
    main.remove()
  })

  it('opening another character resets the variant and the portrait fallback', () => {
    const { rerender } = detail({ showcase: worn })
    const pressed = (name: string): string | null => {
      const group = screen.getByRole('group', { name: 'Build variants' })
      return within(group).getByRole('button', { name }).getAttribute('aria-pressed')
    }
    fireEvent.click(
      within(screen.getByRole('group', { name: 'Build variants' })).getByRole('button', {
        name: 'DoT DPS'
      })
    )
    fireEvent.error(screen.getByAltText('Portrait of Kafka'))
    expect(pressed('DoT DPS')).toBe('true')
    rerender(
      element({
        character: swan,
        build: { ...kafkaBuild, characterId: swan.id },
        showcase: { ...worn, id: swan.id, name: swan.name }
      })
    )
    expect(pressed('DoT Support')).toBe('true')
    expect(pressed('DoT DPS')).toBe('false')
    expect(screen.getByAltText('Portrait of Black Swan').getAttribute('src')).toBe(
      toImgUrl(portraitUrl(swan))
    )
  })

  it('portrait falls back to art; --el and --on-el are set', () => {
    detail()
    const img = screen.getByAltText('Portrait of Kafka')
    expect(img.getAttribute('src')).toBe(toImgUrl(portraitUrl(kafka)))
    fireEvent.error(img)
    expect(img.getAttribute('src')).toBe(toImgUrl(kafka.art))
    const dossier = screen.getByTestId('dossier')
    expect(dossier.style.getPropertyValue('--el')).toBe(elementColor(kafka.element))
    expect(dossier.style.getPropertyValue('--on-el')).toBe(onElementColor(kafka.element))
  })

  it('own button has a fixed label and aria-pressed', () => {
    const onToggleOwned = vi.fn()
    const { rerender } = detail({ onToggleOwned })
    const own = (): HTMLElement => screen.getByRole('button', { name: 'Owned' })
    expect(own().getAttribute('aria-pressed')).toBe('false')
    fireEvent.click(own())
    expect(onToggleOwned).toHaveBeenCalledOnce()
    rerender(element({ owned: new Set([kafka.id]) }))
    expect(own().getAttribute('aria-pressed')).toBe('true')
  })

  it('keeps the roster above the dossier: open character marked, the others open', () => {
    const onOpen = vi.fn()
    detail({ onOpen, owned: new Set([kafka.id, swan.id]) })
    expect(screen.getByRole('button', { name: 'Kafka' }).getAttribute('aria-current')).toBe('true')
    const other = screen.getByRole('button', { name: 'Black Swan' })
    expect(other.getAttribute('aria-current')).toBeNull()
    fireEvent.click(other)
    expect(onOpen).toHaveBeenCalledWith(swan.id)
  })
})

describe('tattico CharacterGrid', () => {
  it('marks not-owned characters and opens on click', () => {
    const onOpen = vi.fn()
    render(<CharacterGrid characters={[kafka, swan]} owned={new Set([kafka.id])} onOpen={onOpen} />)
    const card = screen.getByRole('button', { name: 'Black Swan, not owned' })
    expect(card.classList.contains('not-owned')).toBe(true)
    expect(screen.getByRole('button', { name: 'Kafka' }).classList.contains('not-owned')).toBe(
      false
    )
    fireEvent.click(card)
    expect(onOpen).toHaveBeenCalledWith(swan.id)
  })
})

describe('tattico TierListView', () => {
  const g8: TierList = {
    source: 'Game8',
    sourceUrl: 'https://game8.co/t',
    sourceUpdated: '2026-12-01T00:00:00.000Z',
    modes: [
      {
        mode: 'Overall',
        tiers: ['SS', 'S+', 'S', 'A', 'B', 'C'],
        entries: [
          { characterId: kafka.id, sourceName: 'Kafka', tier: 'SS' },
          { characterId: swan.id, sourceName: 'Black Swan', tier: 'S' },
          { characterId: null, sourceName: 'Mystery', tier: 'T0' }
        ]
      }
    ]
  }
  const bb: TierList = {
    source: 'Beebom',
    sourceUrl: 'https://beebom.com/t',
    modes: [
      {
        mode: 'All',
        tiers: ['SS', 'S', 'A', 'B', 'C', 'D'],
        entries: [
          { characterId: kafka.id, sourceName: 'Kafka', tier: 'B' },
          { characterId: swan.id, sourceName: 'Black Swan', tier: 'S' }
        ]
      }
    ]
  }
  const sources = [
    st({ providerId: 'hsr.tier.game8', kind: 'tier' }),
    st({ providerId: 'hsr.tier.beebom', kind: 'tier', label: 'Beebom' })
  ]
  const view = (onOpen = vi.fn()): ReturnType<typeof render> =>
    render(
      <TierListView
        tiers={[g8, bb]}
        sources={sources}
        characters={[kafka, swan, seele]}
        owned={new Set([kafka.id])}
        onOpen={onOpen}
      />
    )
  const row = (name: string): HTMLElement => screen.getByRole('region', { name })

  it('switches between Game8 and Beebom', () => {
    view()
    expect(screen.getByRole('button', { name: 'Game8' }).getAttribute('aria-pressed')).toBe('true')
    expect(within(row('Tier SS')).getByText('Kafka')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Beebom' }))
    expect(within(row('Tier B')).getByText('Kafka')).toBeTruthy()
  })

  it('marks disagreements with the tier of the other source, also for screen readers', () => {
    view()
    expect(screen.getByText('Beebom: B')).toBeTruthy()
    expect(screen.queryByText('Beebom: S')).toBeNull()
    expect(screen.getByRole('button', { name: 'Kafka, Beebom: B' })).toBeTruthy()
  })

  it('has "Other" and "Not rated yet" rows and greys out characters not owned', () => {
    view()
    expect(within(row('Tier Other')).getByText('Mystery')).toBeTruthy()
    expect(row('Tier Other').classList.contains('tact-other')).toBe(true)
    expect(row('Tier SS').classList.contains('tact-other')).toBe(false)
    expect(within(row('Not rated yet')).getByText('Seele')).toBeTruthy()
    expect(screen.getByRole('button', { name: /Seele/ }).classList.contains('not-owned')).toBe(true)
  })

  it('shows the source badge with the source date and opens characters', () => {
    const onOpen = vi.fn()
    view(onOpen)
    expect(screen.getByText(/Source updated on 01\/12\/2026/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Black Swan/ }))
    expect(onOpen).toHaveBeenCalledWith(swan.id)
  })
})

describe('tattico colours', () => {
  const dir = join(__dirname, '../../src/renderer/src/themes/tattico')
  const tokens = Object.fromEntries(
    [
      ...readFileSync(join(dir, 'tokens.css'), 'utf8').matchAll(/--([\w-]+):\s*(#[0-9a-f]{6});/gi)
    ].map((m) => [m[1], m[2]])
  )
  const css = readFileSync(join(dir, 'views.css'), 'utf8')
  const rgb = (hex: string): number[] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
  const lum = (c: number[]): number => {
    const [r, g, b] = c
      .map((v) => v / 255)
      .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  const contrast = (a: number[], b: number[]): number => {
    const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m)
    return (x + 0.05) / (y + 0.05)
  }

  it.each([
    ['on-accent', 'accent'], // yellow fills
    ['accent', 'ink'], // open character, pressed buttons
    ['surface', 'ink'], // sidebar
    ['on-ink-dim', 'ink'],
    ['warn', 'surface'],
    ['warn', 'bg'],
    ['ok', 'surface'],
    ['dim', 'surface'],
    ['dim', 'bg'],
    ['ink', 'surface'],
    ['ink', 'bg']
  ])('--%s on --%s has a contrast of at least 4.5:1', (text, surface) => {
    expect(contrast(rgb(tokens[text]), rgb(tokens[surface]))).toBeGreaterThanOrEqual(4.5)
  })

  it('text on the element colour is readable for every element', () => {
    for (const e of ['Fire', 'Ice', 'Thunder', 'Wind', 'Quantum', 'Imaginary', 'Physical'])
      expect(contrast(rgb(onElementColor(e)), rgb(elementColor(e)))).toBeGreaterThanOrEqual(4.5)
  })

  it('stripes appear only in the brand mark', () => {
    expect(css.match(/repeating-linear-gradient/g)).toHaveLength(1)
    expect(css).toMatch(/\.sidebar::before \{[^}]*repeating-linear-gradient/)
  })

  it('views use tokens only, no literal colours', () => {
    expect(css).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i)
  })
})

describe('tattico stat bars', () => {
  const share = (field: string, display: string): number | null =>
    statShare({ field, name: field, display })

  it('scales by the prototype maximum', () => {
    expect(STAT_MAX.hp).toBe(5000)
    expect(share('hp', '3450')).toBe(69)
    expect(share('crit_rate', '13.7%')).toBe(13.7)
    expect(share('crit_dmg', '67.4%')).toBe(22.47)
  })

  it('clamps to 0-100%', () => {
    expect(share('spd', '240')).toBe(100)
    expect(share('effect_res', '-5.0%')).toBe(0)
  })

  it('gives no bar for unknown stats, unreadable values or a value in another unit', () => {
    expect(share('thunder_dmg', '10.0%')).toBeNull()
    expect(share('constructor', '10')).toBeNull()
    expect(share('hp', '')).toBeNull()
    expect(share('hp', '43.2%')).toBeNull()
    expect(share('crit_rate', '13')).toBeNull()
  })
})
