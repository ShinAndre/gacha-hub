// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Build, Character, SourceState, TierList } from '../../src/shared/types'
import { parseGame8Build } from '../../src/main/providers/hsr/build-game8'
import { parseCharacters } from '../../src/main/providers/hsr/characters'
import { THEMES } from '../../src/renderer/src/themes'
import { portraitUrl } from '../../src/shared/portrait'
import { elementColor, elementName, onElementColor, pathName } from '../../src/shared/elements'
import { buildErrorMessage } from '../../src/shared/sourceErrors'
import { toImgUrl } from '../../src/shared/imgUrl'
import { parseMihomo } from '../../src/main/providers/hsr/account-mihomo'

const { CharacterGrid, CharacterDetail, TierListView } = THEMES.cinematico.views
const fx = (n: string): string => readFileSync(join(__dirname, '../../fixtures/hsr', n), 'utf8')
const chars = parseCharacters(JSON.parse(fx('characters.json')))
const byName = (n: string): Character => chars.find((c) => c.name === n)!
const kafka = byName('Kafka')
const kafkaBuild = parseGame8Build(
  fx('game8-kafka.html'),
  '1005',
  'https://game8.co/games/Honkai-Star-Rail/archives/405755'
)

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

function detail(
  over: { build?: Build | null; buildState?: SourceState | null; owned?: Set<string> } = {}
): ReturnType<typeof render> {
  const ownedSet = over.owned ?? new Set<string>()
  return render(
    <CharacterDetail
      character={kafka}
      build={over.build === undefined ? kafkaBuild : over.build}
      buildState={over.buildState === undefined ? st() : over.buildState}
      owned={ownedSet.has(kafka.id)}
      onToggleOwned={() => {}}
      characters={chars}
      ownedSet={ownedSet}
      onOpen={() => {}}
    />
  )
}

describe('cinematico CharacterDetail', () => {
  it('shows the build of Kafka', () => {
    detail()
    expect(screen.getByRole('heading', { level: 2, name: 'Kafka' })).toBeTruthy()
    expect(screen.getAllByText('Patience Is All You Need').length).toBeGreaterThan(0)
  })

  it('build null with error: "Build unavailable" and a link to the source', () => {
    detail({ build: null, buildState: st({ state: 'error', error: 'boom' }) })
    expect(screen.getByText('Build unavailable')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Open the source/ }))
    expect(hub.openExternal).toHaveBeenCalledWith(
      'https://game8.co/games/Honkai-Star-Rail/archives/633162'
    )
  })

  it('a team with every member owned says "You can build it"', () => {
    const team = { name: 'DoT', members: ['Kafka', 'Black Swan'] }
    const owned = new Set([kafka.id, byName('Black Swan').id])
    detail({ build: { ...kafkaBuild, teams: [team] }, owned })
    expect(screen.getByText('You can build it')).toBeTruthy()
  })

  it('a team with missing members lists them after "Missing:"', () => {
    const team = { name: 'DoT', members: ['Kafka', 'Black Swan', 'Nobody Real'] }
    detail({ build: { ...kafkaBuild, teams: [team] }, owned: new Set([kafka.id]) })
    expect(screen.getByText('Missing: Black Swan, Nobody Real')).toBeTruthy()
  })

  it('variant switcher defaults to the first and switches', () => {
    detail()
    const first = screen.getByRole('button', { name: 'DoT Support' })
    expect(first.getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(screen.getByRole('button', { name: 'DoT DPS' }))
    expect(screen.getByRole('button', { name: 'DoT DPS' }).getAttribute('aria-pressed')).toBe(
      'true'
    )
    expect(screen.getAllByText('Revelry by the Sea').length).toBeGreaterThan(0)
  })

  it('old cache without variants uses the top-level fields', () => {
    const old = {
      ...kafkaBuild,
      variants: undefined as unknown as Build['variants'],
      weapons: ['Only Cone']
    }
    detail({ build: old })
    expect(screen.getByText('Only Cone')).toBeTruthy()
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
    expect(screen.getAllByText('not listed by the source').length).toBeGreaterThanOrEqual(3)
  })

  it('full-height portrait falls back to art on error and sets --el', () => {
    const { container } = detail()
    const img = screen.getByAltText('Portrait of Kafka') as HTMLImageElement
    expect(img.getAttribute('src')).toBe(toImgUrl(portraitUrl(kafka)))
    fireEvent.error(img)
    expect(img.getAttribute('src')).toBe(toImgUrl(kafka.art))
    const root = container.firstElementChild as HTMLElement
    expect(root.style.getPropertyValue('--el')).toBe(elementColor(kafka.element))
  })
})

function lum(hex: string): number {
  const ch = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2]
}
const contrast = (a: string, b: string): number => {
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m)
  return (x + 0.05) / (y + 0.05)
}

describe('element colours and names', () => {
  const ELEMENTS = ['Fire', 'Ice', 'Thunder', 'Wind', 'Quantum', 'Imaginary', 'Physical']
  it('light elements get the dark on-colour, every pair is >= 4.5:1', () => {
    const dark = onElementColor('Physical')
    for (const e of ['Physical', 'Wind', 'Imaginary', 'Ice']) expect(onElementColor(e)).toBe(dark)
    expect(onElementColor('Quantum')).not.toBe(dark)
    for (const e of ELEMENTS)
      expect(contrast(elementColor(e), onElementColor(e))).toBeGreaterThanOrEqual(4.5)
  })
  it('the detail sets --on-el next to --el', () => {
    const { container } = detail()
    const root = container.firstElementChild as HTMLElement
    expect(root.style.getPropertyValue('--on-el')).toBe(onElementColor(kafka.element))
  })
  it('English in-game names, unknown values and prototype keys pass through', () => {
    expect(ELEMENTS.map((e) => elementName(e, 'hsr'))).toEqual([
      'Fire',
      'Ice',
      'Lightning',
      'Wind',
      'Quantum',
      'Imaginary',
      'Physical'
    ])
    expect(
      [
        'Warrior',
        'Rogue',
        'Mage',
        'Shaman',
        'Warlock',
        'Knight',
        'Priest',
        'Memory',
        'Elation'
      ].map((p) => pathName(p, 'hsr'))
    ).toEqual([
      'Destruction',
      'The Hunt',
      'Erudition',
      'Harmony',
      'Nihility',
      'Preservation',
      'Abundance',
      'Remembrance',
      'Elation'
    ])
    expect(elementName('constructor', 'hsr')).toBe('constructor')
    expect(pathName('constructor', 'hsr')).toBe('constructor')
    expect(elementColor('constructor')).toBe(elementColor(undefined))
    expect(onElementColor('constructor')).toBe(onElementColor(undefined))
  })
  it('detail subtitle uses the English in-game names', () => {
    detail()
    expect(screen.getByText('Nihility, Lightning')).toBeTruthy()
  })
})

describe('build error messages', () => {
  it('maps error codes to short messages', () => {
    expect(buildErrorMessage('unreachable')).toBe('Source unreachable')
    expect(buildErrorMessage('not-found')).toBe('No build found at the source')
    expect(buildErrorMessage('layout')).toBe('Page format changed')
    expect(buildErrorMessage('disabled')).toBe('Source disabled in Settings')
  })
  it('the box shows the short message, raw error only as tooltip', () => {
    const raw = 'Could not update the build from Game8: HTTP 404 for https://game8.co/x'
    detail({ build: null, buildState: st({ state: 'error', error: raw, errorCode: 'not-found' }) })
    const msg = screen.getByText('No build found at the source')
    expect(msg.getAttribute('title')).toBe(raw)
    expect(screen.queryByText(raw)).toBeNull()
  })
})

describe('own button', () => {
  it('has a fixed label and reports state with aria-pressed', () => {
    detail()
    expect(screen.getByRole('button', { name: 'Owned' }).getAttribute('aria-pressed')).toBe('false')
    cleanup()
    detail({ owned: new Set([kafka.id]) })
    expect(screen.getByRole('button', { name: 'Owned' }).getAttribute('aria-pressed')).toBe('true')
  })
})

describe('opening another character', () => {
  it('resets the variant selection of the build and of the equipment panel', () => {
    const swan = byName('Black Swan')
    const worn = parseMihomo(JSON.parse(fx('mihomo-700000000.json')), '700000000').characters.find(
      (c) => c.id === '1005'
    )!
    const view = (character: Character): React.JSX.Element => (
      <CharacterDetail
        character={character}
        build={{ ...kafkaBuild, characterId: character.id }}
        buildState={st()}
        owned={false}
        onToggleOwned={() => {}}
        showcase={{ ...worn, id: character.id, name: character.name }}
        characters={chars}
        ownedSet={new Set()}
        onOpen={() => {}}
      />
    )
    const { container, rerender } = render(view(kafka))
    const variants = (): HTMLElement => screen.getByRole('group', { name: 'Build variants' })
    const equip = (): HTMLElement => container.querySelector('.equip-panel') as HTMLElement
    fireEvent.click(within(variants()).getByRole('button', { name: 'DoT DPS' }))
    fireEvent.click(within(equip()).getByRole('button', { name: 'DoT DPS' }))
    expect(
      within(variants()).getByRole('button', { name: 'DoT DPS' }).getAttribute('aria-pressed')
    ).toBe('true')
    rerender(view(swan))
    expect(
      within(variants()).getByRole('button', { name: 'DoT Support' }).getAttribute('aria-pressed')
    ).toBe('true')
    expect(
      within(variants()).getByRole('button', { name: 'DoT DPS' }).getAttribute('aria-pressed')
    ).toBe('false')
    expect(
      within(equip()).getByRole('button', { name: 'DoT Support' }).getAttribute('aria-current')
    ).toBe('true')
  })
})

describe('shared helpers', () => {
  it('portraitUrl uses StarRailRes portrait for hsr', () => {
    expect(portraitUrl(kafka)).toBe(
      'https://raw.githubusercontent.com/Mar-7th/StarRailRes/master/image/character_portrait/1005.png'
    )
    expect(portraitUrl({ ...kafka, game: 'zzz' })).toBe(kafka.art)
  })
  it('elementColor maps Thunder to violet and has a fallback', () => {
    expect(elementColor('Thunder').toLowerCase()).toBe('#8872f1')
    expect(elementColor(undefined)).toBeTruthy()
  })
})

describe('cinematico CharacterGrid', () => {
  it('marks not-owned characters and opens on click', () => {
    const onOpen = vi.fn()
    render(
      <CharacterGrid
        characters={[kafka, byName('Black Swan')]}
        owned={new Set([kafka.id])}
        onOpen={onOpen}
      />
    )
    const swan = screen.getByRole('button', { name: /Black Swan/ })
    expect(swan.className).toMatch(/not-owned/)
    expect(screen.getByRole('button', { name: /Kafka/ }).className).not.toMatch(/not-owned/)
    fireEvent.click(swan)
    expect(onOpen).toHaveBeenCalledWith(byName('Black Swan').id)
  })
})

describe('cinematico TierListView', () => {
  const swan = byName('Black Swan')
  const seele = byName('Seele')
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
          { characterId: null, sourceName: 'Mystery', tier: 'A' }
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

  it('shows the first source, with a switch to the second', () => {
    view()
    expect(screen.getByRole('button', { name: 'Game8' }).getAttribute('aria-pressed')).toBe('true')
    const ss = screen.getByRole('region', { name: 'Tier SS' })
    expect(within(ss).getByText('Kafka')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Beebom' }))
    expect(within(screen.getByRole('region', { name: 'Tier B' })).getByText('Kafka')).toBeTruthy()
  })

  it('marks disagreements with the other source tier', () => {
    view()
    expect(screen.getByText('Beebom: B')).toBeTruthy()
    expect(screen.queryByText('Beebom: S')).toBeNull()
  })

  it('entries with a tier outside the declared list go in "Other"', () => {
    const odd: TierList = {
      ...g8,
      modes: [
        {
          ...g8.modes[0],
          entries: [
            ...g8.modes[0].entries,
            { characterId: seele.id, sourceName: 'Seele', tier: 'T0' }
          ]
        }
      ]
    }
    render(
      <TierListView
        tiers={[odd]}
        characters={[kafka, swan, seele]}
        owned={new Set()}
        onOpen={vi.fn()}
      />
    )
    expect(
      within(screen.getByRole('region', { name: 'Tier Other' })).getByText('Seele')
    ).toBeTruthy()
  })

  it('lists unrated characters and unmatched names', () => {
    view()
    const group = screen.getByRole('region', { name: 'Not rated yet' })
    expect(within(group).getByText('Seele')).toBeTruthy()
    expect(screen.getByText('Mystery')).toBeTruthy()
  })

  it('shows the source badge with the source date and opens characters', () => {
    const onOpen = vi.fn()
    view(onOpen)
    expect(screen.getByText(/Source updated on 01\/12\/2026/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Black Swan/ }))
    expect(onOpen).toHaveBeenCalledWith(swan.id)
  })
})
