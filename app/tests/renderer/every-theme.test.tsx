// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import type { Settings } from '../../src/main/settings'
import { THEMES } from '../../src/renderer/src/themes'
import type { Build, Character, SourceState, TierList } from '../../src/shared/types'

const ALL = Object.keys(THEMES) as Settings['theme'][]
const alpha: Character = { id: '1', game: 'hsr', name: 'Alpha', rarity: 5, icon: '', art: '' }
const state = (label: string): SourceState => ({
  providerId: label,
  kind: 'tier',
  label,
  state: 'fresh',
  fetchedAt: '2026-12-10T10:30:00.000Z'
})

afterEach(() => {
  cleanup()
  document.documentElement.removeAttribute('data-theme')
})

/** Selectors of the rules that fade or grey something. */
function fadingSelectors(theme: string): string[] {
  const src = join(__dirname, '../../src/renderer/src')
  const css = ['assets/main.css', 'components/parts.css', `themes/${theme}/views.css`]
    .map((f) => readFileSync(join(src, f), 'utf8').replace(/\/\*[^]*?\*\//g, ''))
    .join('\n')
  return (
    [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
      .filter(([, , body]) => /opacity: 0?\.\d|grayscale/.test(body))
      .map(([, selector]) => selector.trim())
      // the steps of an animation are not selectors
      .filter((selector) => !/^(from|to|[\d.]+%)/.test(selector))
  )
}

describe.each(ALL)('%s', (theme) => {
  const { CharacterGrid, TierListView, CharacterDetail } = THEMES[theme].views
  /** what a source with little data gives */
  const bare: Character = { ...alpha, game: 'zzz', rarity: 0 }
  const page = (c: Character): React.JSX.Element => (
    <>
      <CharacterGrid characters={[c]} owned={new Set()} onOpen={() => {}} />
      <CharacterDetail
        character={c}
        build={null}
        buildState={null}
        owned={false}
        onToggleOwned={() => {}}
        characters={[c]}
        ownedSet={new Set()}
        onOpen={() => {}}
      />
    </>
  )

  it('rarity 0 shows no stars and no "0 stars" label', () => {
    const { container, rerender } = render(page({ ...bare, rarity: 4 }))
    expect(container.textContent).toMatch(/[★✦◆■✹❖✧❂]{4}/)
    expect(container.querySelector('[aria-label="4 stars"]')).toBeTruthy()
    rerender(page(bare))
    expect(container.textContent).not.toMatch(/[★✦◆■✹❖✧❂]/)
    expect(container.querySelector('[aria-label$="stars"]')).toBeNull()
    expect(container.querySelector('[class*="rarity"], [class*="stars"]')).toBeNull()
  })

  it('rarity 6 shows six stars', () => {
    const { container } = render(page({ ...bare, rarity: 6 }))
    expect(container.querySelector('[aria-label="6 stars"]')!.textContent).toMatch(
      /^[★✦◆■✹❖✧❂]{6}$/
    )
  })

  it('finds in the tier lists by name, other name and what the source calls it', () => {
    const beta: Character = { ...alpha, id: '2', name: 'Bêta', aliases: ['Second'] }
    const gamma: Character = { ...alpha, id: '3', name: 'Gamma' }
    const entry = (
      characterId: string | null,
      sourceName: string,
      tier: string,
      note?: string[]
    ): TierList['modes'][number]['entries'][number] => ({ characterId, sourceName, tier, note })
    const list = (source: string): TierList => ({
      game: 'hsr',
      source,
      sourceUrl: '',
      modes: [
        {
          mode: 'Overall',
          tiers: ['S', 'A'],
          entries: [
            entry('1', 'Alpha', 'S', ['Summer Dress']),
            entry('2', 'Beta', 'A'),
            entry(null, 'Somebody New', 'A')
          ]
        }
      ]
    })
    const tiers = [list('Game8'), list('Beebom')]
    const onSearch = vi.fn()
    const view = (search?: string): React.JSX.Element => (
      <TierListView
        tiers={tiers}
        characters={[alpha, beta, gamma]}
        owned={new Set()}
        onOpen={() => {}}
        search={search}
        onSearch={onSearch}
      />
    )
    const { container, rerender } = render(view(''))
    const ids = (): (string | undefined)[] =>
      [...container.querySelectorAll<HTMLElement>('[data-character]')].map(
        (b) => b.dataset.character
      )
    const rows = (): (string | null)[] =>
      screen.queryAllByRole('region').map((r) => r.getAttribute('aria-label'))
    expect(ids()).toEqual(['1', '2', '3'])
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'beta' } })
    expect(onSearch).toHaveBeenCalledWith('beta')
    rerender(view('beta'))
    expect([ids(), rows()]).toEqual([['2'], ['Tier A']])
    rerender(view('second'))
    expect(ids()).toEqual(['2'])
    rerender(view('summer'))
    expect([ids(), rows()]).toEqual([['1'], ['Tier S']])
    rerender(view('gam'))
    expect(rows()).toEqual(['Not rated yet'])
    rerender(view('somebody'))
    expect([ids(), rows()]).toEqual([[], ['Tier A']])
    rerender(view('nobody'))
    expect(rows()).toEqual([])
    expect(screen.getByText('No character matches “nobody” in this list.')).toBeTruthy()
    // the same between two sources
    fireEvent.click(screen.getByRole('button', { name: 'Compare' }))
    expect(ids()).toEqual([])
    expect(screen.queryByText(/a level or more apart/)).toBeNull()
    rerender(view('beta'))
    expect(ids()).toEqual(['2'])
  })

  it('no element and no path shows no "undefined"', () => {
    const { container } = render(page(bare))
    expect(container.innerHTML).not.toMatch(/undefined|null|NaN/)
    expect(screen.getAllByText(/not listed by the source/).length).toBeGreaterThan(0)
  })

  it('a build with labelled fields shows them in its own words, and nothing of Star Rail', () => {
    const variant = (name: string, engine: string): Build['variants'][number] => ({
      name,
      weapons: [],
      sets: [],
      planars: [],
      mainStats: {},
      subStats: [],
      fields: [
        { label: 'W-Engine', values: [engine] },
        // the same piece twice is not a mistake
        { label: 'Gear', values: ['Ring', 'Ring'] }
      ]
    })
    const build: Build = {
      ...variant('', ''),
      characterId: '1',
      source: 'Game8',
      sourceUrl: 'https://x.test',
      variants: [variant('Stun', 'Spectral Gaze'), variant('DPS', 'Six Shooter')],
      fields: [{ label: 'Skill priority', values: ['Core', 'Dodge'] }],
      skillPriority: null,
      teams: [{ name: 'First', members: ['Alpha', 'Astra', 'Beta'] }],
      summary: 'Stun enemies.'
    }
    const errors = vi.spyOn(console, 'error')
    const chars: Character[] = [bare, { ...bare, id: '2', name: 'Astra Yao' }]
    render(
      <CharacterDetail
        character={bare}
        build={build}
        buildState={null}
        owned={false}
        onToggleOwned={() => {}}
        characters={chars}
        ownedSet={new Set(['1', '2'])}
        onOpen={() => {}}
      />
    )
    const part = within(screen.getByRole('region', { name: 'Recommended build' }))
    expect(part.getByText('Spectral Gaze')).toBeTruthy()
    expect(part.getAllByText('Ring')).toHaveLength(2)
    expect(part.getByText('Skill priority')).toBeTruthy()
    expect(part.getByText('Core › Dodge')).toBeTruthy()
    expect(part.getByText('Stun enemies.')).toBeTruthy()
    expect(part.queryByText(/Light cone|Relic|Ornament|Trace|not listed/i)).toBeNull()
    fireEvent.click(part.getByRole('button', { name: 'DPS' }))
    expect(part.getByText('Six Shooter')).toBeTruthy()
    expect(part.queryByText('Spectral Gaze')).toBeNull()
    // "Astra" is Astra Yao by the aliases of the game
    expect(screen.getByText('Missing: Beta')).toBeTruthy()
    expect(errors).not.toHaveBeenCalled()
    errors.mockRestore()
  })

  it.each([
    [['Splash Queen'], 'Splash Queen', undefined],
    [['Splash Queen', 'Alpha'], 'Splash Queen', '+1'],
    [['Splash Queen', 'Rose', 'Alpha'], 'Splash Queen', '+2']
  ])(
    'the tier list shows the first of %j and how many more, with all of them as tooltip',
    (note, first, more) => {
      const list: TierList = {
        source: 'PocketGamer',
        sourceUrl: 'https://x.test',
        modes: [
          {
            mode: 'Overall',
            tiers: ['S'],
            entries: [{ characterId: '1', sourceName: 'Splash Queen', tier: 'S', note }]
          }
        ]
      }
      render(
        <TierListView tiers={[list]} characters={[bare]} owned={new Set()} onOpen={() => {}} />
      )
      const line = screen.getByTitle(note.join(', '))
      expect(line.textContent).toBe([first, more].filter(Boolean).join(' '))
      // the count is a part of its own, so that only the name is cut
      if (more) expect(screen.getByText(more)).not.toBe(screen.getByText(first))
      expect(
        screen.getByRole('button', { name: `Alpha, ${note.join(', ')}, not owned` })
      ).toBeTruthy()
    }
  )

  it('the portrait says which game it is from, for the point its crop has to keep', () => {
    render(page(bare))
    expect(screen.getByRole('img', { name: 'Portrait of Alpha' }).dataset.game).toBe('zzz')
  })

  it('the character page writes out everything the source ranks, and nothing without it', () => {
    const detail = (rankedAs?: { source: string; names: string[] }[]): React.JSX.Element => (
      <CharacterDetail
        character={bare}
        build={null}
        buildState={null}
        owned={false}
        onToggleOwned={() => {}}
        characters={[bare]}
        ownedSet={new Set()}
        onOpen={() => {}}
        rankedAs={rankedAs}
      />
    )
    const { container, rerender } = render(
      detail([{ source: 'PocketGamer', names: ['Splash Queen', 'Rose', 'Alpha'] }])
    )
    expect(container.querySelector('.ranked-names')!.textContent).toBe(
      'In the PocketGamer tier list: Splash Queen, Rose, Alpha'
    )
    rerender(detail([]))
    expect(container.querySelector('.ranked-names')).toBeNull()
    rerender(detail())
    expect(container.querySelector('.ranked-names')).toBeNull()
  })

  it('the tier of the other source is not faded on a character not owned', () => {
    document.documentElement.dataset.theme = theme
    const list = (source: string, tier: string): TierList => ({
      source,
      sourceUrl: 'https://x.test',
      modes: [
        {
          mode: 'Overall',
          tiers: [tier],
          entries: [{ characterId: '1', sourceName: 'Alpha', tier }]
        }
      ]
    })
    render(
      <TierListView
        tiers={[list('Game8', 'SS'), list('Beebom', 'B')]}
        sources={[state('Game8'), state('Beebom')]}
        characters={[alpha]}
        owned={new Set()}
        onOpen={() => {}}
      />
    )
    const note = screen.getByText('Beebom: B')
    const picture = note.closest('button')!.querySelector('img')!
    const fading = fadingSelectors(theme)
    expect(fading.some((s) => picture.closest(s))).toBe(true)
    expect(fading.filter((s) => note.closest(s))).toEqual([])
  })

  it('Compare puts the two sources side by side in a table', () => {
    const beta: Character = { ...alpha, id: '2', name: 'Beta' }
    const gamma: Character = { ...alpha, id: '3', name: 'Gamma' }
    const list = (source: string, tiers: Record<string, string>, version: string): TierList => ({
      source,
      sourceUrl: 'https://x.test',
      sourceUpdated: '2020-01-02T00:00:00.000Z',
      version,
      modes: [
        {
          mode: 'Overall',
          tiers: ['SS', 'S', 'B'],
          entries: Object.entries(tiers).map(([characterId, tier]) => ({
            characterId,
            sourceName: characterId,
            tier
          }))
        }
      ]
    })
    const opened: string[] = []
    const lists = [
      list('Game8', { 1: 'S', 2: 'SS', 3: 'S' }, '4.8'),
      list('Beebom', { 1: 'S', 2: 'B' }, '4.7')
    ]
    const saved: SourceState = { ...state('Beebom'), state: 'saved', error: 'HTTP 503' }
    const view = (tiers: TierList[]): React.JSX.Element => (
      <TierListView
        tiers={tiers}
        sources={[state('Game8'), saved].slice(0, tiers.length)}
        characters={[alpha, beta, gamma]}
        owned={new Set(['2'])}
        onOpen={(id) => opened.push(id)}
      />
    )
    const { rerender } = render(view(lists))
    expect(screen.queryByRole('table')).toBeNull()
    const compare = screen.getByRole('button', { name: 'Compare' })
    compare.focus()
    fireEvent.click(compare)
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Compare' }))
    expect(screen.getByRole('button', { name: 'Compare' }).getAttribute('aria-pressed')).toBe(
      'true'
    )
    expect(screen.getByRole('button', { name: 'Game8' }).getAttribute('aria-pressed')).toBe('false')

    expect(screen.getAllByRole('columnheader').map((h) => h.textContent)).toEqual([
      'Character',
      'Game8',
      'Beebom',
      'Difference'
    ])
    const cells = (): (string | null)[][] =>
      screen
        .getAllByRole('row')
        .slice(1)
        .map((r) => [...r.children].map((c) => c.textContent))
    const [about, ...rows] = cells()
    expect(about[1]).toContain('Source updated on 02/01/2020 Possibly outdated')
    expect(about[1]).toContain('Version 4.8')
    expect(about[2]).toContain('Beebom is not responding')
    expect(rows).toEqual([
      ['Beta', 'SS', 'B', '4 levels apart'],
      ['Alpha', 'S', 'S', 'Same level'],
      ['Gamma', 'S', 'Not rated', 'Not compared']
    ])
    expect(document.querySelectorAll('.compare-gap')).toHaveLength(1)
    expect(screen.getByRole('button', { name: 'Alpha, not owned' })).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Only differences' }))
    expect(
      cells()
        .slice(1)
        .map((r) => r[0])
    ).toEqual(['Beta'])
    expect(screen.getByRole('status').textContent).toBe(
      '1 character, 1 rated 2 or more levels apart'
    )
    fireEvent.click(screen.getByRole('button', { name: 'Beta' }))
    expect(opened).toEqual(['2'])

    const text = (tiers: TierList[]): string => {
      rerender(view(tiers))
      return screen.getByRole('table').querySelector('caption')!.textContent!
    }
    expect(text(lists)).toContain(
      "The scale behind the differences is Gacha Hub's own judgement, not the sources'. Gacha Hub counts Game8's S+ as between Beebom's SS and S."
    )

    // one list left: back to it, and no choice to make
    rerender(view(lists.slice(0, 1)))
    expect(screen.queryByRole('table')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Compare' })).toBeNull()
    expect(screen.getByRole('region', { name: 'Tier SS' })).toBeTruthy()
    // the second list is back: Compare is a choice again, not forced
    rerender(view(lists))
    expect(screen.getByRole('button', { name: 'Compare' }).getAttribute('aria-pressed')).toBe(
      'false'
    )
  })

  it('Compare explains gaps the letters do not show, and lists without a mode in common', () => {
    const list = (source: string, mode: string, tiers: Record<string, string>): TierList => ({
      game: 'ef',
      source,
      sourceUrl: 'https://x.test',
      modes: [
        {
          mode,
          tiers: ['S+', 'S', 'A'],
          entries: Object.entries(tiers).map(([characterId, tier]) => ({
            characterId,
            sourceName: characterId,
            tier
          }))
        }
      ]
    })
    const beta: Character = { ...alpha, id: '2', name: 'Beta' }
    render(
      <TierListView
        tiers={[
          list('Game8', 'Overall', { 1: 'S', 2: 'S+' }),
          list('PocketGamer', 'DPS', { 1: 'S', 2: 'S+' })
        ]}
        characters={[alpha, beta]}
        owned={new Set()}
        onOpen={() => {}}
      />
    )
    fireEvent.click(screen.getByRole('button', { name: 'Compare' }))
    expect(screen.getByRole('table').querySelector('caption')!.textContent).toContain(
      "Game8 gives one overall level, PocketGamer one per role. Each character's best role is used, so read these differences with care."
    )
    const gaps = (): (string | null)[] =>
      [...document.querySelectorAll('tbody tr')].map((r) => r.lastElementChild!.textContent)
    expect(gaps()).toEqual([
      "1 level apart (PocketGamer's S+ counts as SS)",
      "About the same (PocketGamer's S counts as S+ or S)"
    ])
    fireEvent.click(screen.getByRole('button', { name: 'Only differences' }))
    expect(gaps()).toHaveLength(1)
  })

  it('"Only differences" says so when no gap reaches a level', () => {
    const list = (source: string): TierList => ({
      source,
      sourceUrl: 'https://x.test',
      modes: [
        {
          mode: 'Overall',
          tiers: ['S'],
          entries: [{ characterId: '1', sourceName: 'Alpha', tier: 'S' }]
        }
      ]
    })
    render(
      <TierListView
        tiers={[list('Game8'), list('Beebom')]}
        characters={[alpha]}
        owned={new Set()}
        onOpen={() => {}}
      />
    )
    fireEvent.click(screen.getByRole('button', { name: 'Compare' }))
    fireEvent.click(screen.getByRole('button', { name: 'Only differences' }))
    expect(screen.getByText('No character is rated a level or more apart.')).toBeTruthy()
  })

  it('a refused list is called incomplete, with the reason as tooltip', () => {
    const list: TierList = {
      source: 'Game8',
      sourceUrl: 'https://x.test',
      modes: [
        {
          mode: 'Overall',
          tiers: ['S'],
          entries: [{ characterId: '1', sourceName: 'Alpha', tier: 'S' }]
        }
      ]
    }
    const refused: SourceState = {
      ...state('Game8'),
      state: 'saved',
      error: 'The new list lost 14 characters',
      errorCode: 'layout'
    }
    const { container } = render(
      <TierListView
        tiers={[list]}
        characters={[alpha]}
        owned={new Set()}
        sources={[refused]}
        onOpen={() => {}}
      />
    )
    const badge = container.querySelector('.source-badge')!
    expect(badge.textContent).toBe('Game8 Copy from 10/12/2026. The new data looks incomplete')
    expect(badge.getAttribute('title')).toBe('The new list lost 14 characters')
  })

  it('the teams show their source and its date', () => {
    const build: Build = {
      characterId: '1',
      source: 'Game8',
      sourceUrl: 'https://x.test',
      weapons: [],
      sets: [],
      planars: [],
      mainStats: {},
      subStats: [],
      variants: [],
      skillPriority: null,
      teams: [{ name: 'Team', members: ['Alpha'] }],
      summary: '',
      sourceUpdated: '2020-01-02T00:00:00.000Z'
    }
    render(
      <CharacterDetail
        character={alpha}
        build={build}
        buildState={state('Game8')}
        owned={false}
        onToggleOwned={() => {}}
        characters={[alpha]}
        ownedSet={new Set()}
        onOpen={() => {}}
      />
    )
    const teams = within(screen.getByRole('region', { name: 'Recommended teams' }))
    expect(teams.getByText('Game8')).toBeTruthy()
    expect(teams.getByText('Source updated on 02/01/2020')).toBeTruthy()
    expect(teams.getByText('Possibly outdated')).toBeTruthy()
  })
})
