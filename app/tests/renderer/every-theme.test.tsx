// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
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
  return [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .filter(([, , body]) => /opacity: 0?\.\d|grayscale/.test(body))
    .map(([, selector]) => selector.trim())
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
    expect(container.textContent).toMatch(/[★✦◆]{4}/)
    expect(container.querySelector('[aria-label="4 stars"]')).toBeTruthy()
    rerender(page(bare))
    expect(container.textContent).not.toMatch(/[★✦◆]/)
    expect(container.querySelector('[aria-label$="stars"]')).toBeNull()
    expect(container.querySelector('[class*="rarity"], [class*="stars"]')).toBeNull()
  })

  it('rarity 6 shows six stars', () => {
    const { container } = render(page({ ...bare, rarity: 6 }))
    expect(container.querySelector('[aria-label="6 stars"]')!.textContent).toMatch(/^[★✦◆]{6}$/)
  })

  it('no element and no path shows no "undefined"', () => {
    const { container } = render(page(bare))
    expect(container.innerHTML).not.toMatch(/undefined|null|NaN/)
    expect(screen.getAllByText('not listed by the source').length).toBeGreaterThan(0)
  })

  it('a game without builds says so', () => {
    render(page(bare))
    expect(screen.getByText('Builds are not available for this game yet.')).toBeTruthy()
    expect(screen.queryByText('Loading build…')).toBeNull()
  })

  it.each([
    [['Splash Queen'], 'Splash Queen', undefined],
    [['Splash Queen', 'Alpha'], 'Splash Queen', '+1'],
    [['Splash Queen', 'Rose', 'Alpha'], 'Splash Queen', '+2']
  ])('the tier list shows the first of %j and how many more, with all of them as tooltip', (note, first, more) => {
    const list: TierList = {
      source: 'PocketGamer',
      sourceUrl: 'https://x.test',
      modes: [{ mode: 'Overall', tiers: ['S'], entries: [{ characterId: '1', sourceName: 'Splash Queen', tier: 'S', note }] }]
    }
    render(<TierListView tiers={[list]} characters={[bare]} owned={new Set()} onOpen={() => {}} />)
    const line = screen.getByTitle(note.join(', '))
    expect(line.textContent).toBe([first, more].filter(Boolean).join(' '))
    // the count is a part of its own, so that only the name is cut
    if (more) expect(screen.getByText(more)).not.toBe(screen.getByText(first))
    expect(screen.getByRole('button', { name: `Alpha, ${note.join(', ')}, not owned` })).toBeTruthy()
  })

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
    const { container, rerender } = render(detail([{ source: 'PocketGamer', names: ['Splash Queen', 'Rose', 'Alpha'] }]))
    expect(container.querySelector('.ranked-names')!.textContent).toBe('In the PocketGamer tier list: Splash Queen, Rose, Alpha')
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
      modes: [{ mode: 'Overall', tiers: [tier], entries: [{ characterId: '1', sourceName: 'Alpha', tier }] }]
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

  it('a refused list is called incomplete, with the reason as tooltip', () => {
    const list: TierList = { source: 'Game8', sourceUrl: 'https://x.test', modes: [{ mode: 'Overall', tiers: ['S'], entries: [{ characterId: '1', sourceName: 'Alpha', tier: 'S' }] }] }
    const refused: SourceState = { ...state('Game8'), state: 'saved', error: 'The new list lost 14 characters', errorCode: 'layout' }
    const { container } = render(<TierListView tiers={[list]} characters={[alpha]} owned={new Set()} sources={[refused]} onOpen={() => {}} />)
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
