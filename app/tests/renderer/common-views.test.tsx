// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import type {
  Build,
  BuildVariant,
  Code,
  ShowcaseCharacter,
  SourceState
} from '../../src/shared/types'
import { parseMihomo } from '../../src/main/providers/hsr/account-mihomo'
import raw from '../../fixtures/hsr/mihomo-700000000.json'
import { CodesView } from '../../src/renderer/src/components/CodesView'
import { AccountView } from '../../src/renderer/src/components/AccountView'
import { EquipPanel } from '../../src/renderer/src/components/EquipPanel'

const showcase = parseMihomo(raw, '700000000')
const kafka = showcase.characters.find((c) => c.id === '1005')!
const state = (over: Partial<SourceState> = {}): SourceState => ({
  providerId: 'hsr.codes-hoyo',
  kind: 'codes',
  label: 'Hoyo',
  state: 'fresh',
  fetchedAt: '2026-12-10T10:30:00.000Z',
  ...over
})
const code = (over: Partial<Code> = {}): Code => ({
  code: 'ABC',
  rewards: '100 Jade',
  status: 'active',
  seenActiveIn: ['Hoyo', 'PocketGamer'],
  seenExpiredIn: [],
  lastSeen: '2026-12-10T10:30:00.000Z',
  ...over
})
const variant = (name: string, sets: string[]): BuildVariant => ({
  name,
  weapons: ['W'],
  sets,
  planars: ['P'],
  mainStats: {},
  subStats: []
})
const build = (variants: BuildVariant[]): Build => ({
  characterId: '1005',
  source: 'Game8',
  sourceUrl: 'https://game8.co/x',
  weapons: variants[0].weapons,
  sets: variants[0].sets,
  planars: variants[0].planars,
  mainStats: {},
  subStats: [],
  variants,
  skillPriority: null,
  teams: [],
  summary: ''
})

let hub: Record<string, ReturnType<typeof vi.fn>>
beforeEach(() => {
  hub = {
    openExternal: vi.fn(async () => {}),
    linkAccount: vi.fn(async () => ({
      state: state({ providerId: 'hsr.account', kind: 'account', label: 'Mihomo' }),
      data: showcase
    })),
    getSavedBuild: vi.fn(async () => null),
    getBuild: vi.fn(async () => ({ state: state({ kind: 'build' }), data: null })),
    getCosts: vi.fn(async () => ({ state: state({ kind: 'costs' }), data: null }))
  }
  vi.stubGlobal('hub', hub)
  window.hub = hub as unknown as typeof window.hub
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('CodesView', () => {
  it('empty list shows "No active codes"', () => {
    render(<CodesView game="hsr" codes={[]} sources={[state()]} />)
    expect(screen.getByText('No active codes')).toBeTruthy()
    expect(screen.getByText('Hoyo')).toBeTruthy()
  })
  it('uncertain code shows "Uncertain" and disagreeing sources', () => {
    render(
      <CodesView
        game="hsr"
        codes={[code({ status: 'uncertain', seenExpiredIn: ['Beebom'] })]}
        sources={[]}
      />
    )
    expect(screen.getByText('Uncertain')).toBeTruthy()
    expect(screen.getByText(/Beebom/)).toBeTruthy()
  })
  it('shows sources, date and missing rewards text', () => {
    render(<CodesView game="hsr" codes={[code({ rewards: '' })]} sources={[]} />)
    expect(screen.getByText(/Hoyo, PocketGamer/)).toBeTruthy()
    expect(screen.getByText(/checked on 10\/12\/2026/)).toBeTruthy()
    expect(screen.getByText('not listed by the source')).toBeTruthy()
  })
  it('a code whose sources have no date says nothing about it', () => {
    render(<CodesView game="hsr" codes={[code({ lastSeen: undefined })]} sources={[]} />)
    expect(screen.queryByText(/checked on/)).toBeNull()
  })
  it('Redeem encodes the code', () => {
    render(<CodesView game="hsr" codes={[code({ code: 'A&b=1 #é' })]} sources={[]} />)
    fireEvent.click(screen.getByRole('button', { name: 'Redeem' }))
    expect(hub.openExternal).toHaveBeenCalledWith(
      'https://hsr.hoyoverse.com/gift?code=A%26b%3D1%20%23%C3%A9'
    )
  })
  it('Redeem opens the redeem link', () => {
    render(<CodesView game="hsr" codes={[code()]} sources={[]} />)
    fireEvent.click(screen.getByRole('button', { name: 'Redeem' }))
    expect(hub.openExternal).toHaveBeenCalledWith('https://hsr.hoyoverse.com/gift?code=ABC')
  })
  it('Copy: success then failure', async () => {
    const writeText = vi
      .fn()
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error('no'))
    vi.stubGlobal('navigator', { clipboard: { writeText } })
    render(<CodesView game="hsr" codes={[code()]} sources={[]} />)
    fireEvent.click(screen.getByRole('button', { name: 'Copy' }))
    expect(await screen.findByText('Copied')).toBeTruthy()
    expect(writeText).toHaveBeenCalledWith('ABC')
    fireEvent.click(screen.getByRole('button', { name: /Copy/ }))
    expect(await screen.findByText('Copy failed')).toBeTruthy()
  })
})

describe('CodesView of the other games', () => {
  const codes = [
    {
      code: 'A1B2',
      rewards: 'x',
      status: 'active' as const,
      seenActiveIn: ['S'],
      seenExpiredIn: []
    }
  ]
  it('a game that redeems only inside the game says where, without a button', () => {
    render(<CodesView game="czn" codes={codes} sources={[]} />)
    expect(screen.getByText(/redeemed in the game: Settings/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Redeem' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Copy' })).toBeTruthy()
  })
  it('Redeem opens the page of the game; the end date is shown', () => {
    const openExternal = vi.fn(async () => {})
    window.hub = { openExternal } as unknown as typeof window.hub
    const dated = [{ ...codes[0], expires: '2026-12-31T23:59:59.000Z' }]
    render(<CodesView game="zzz" codes={dated} sources={[]} />)
    expect(screen.getByText(/valid until 31\/12\/2026/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Redeem' }))
    expect(openExternal).toHaveBeenCalledWith('https://zenless.hoyoverse.com/redemption?code=A1B2')
  })
})

describe('CodesView source dates', () => {
  it('old or retired source shows stale warning and source date', () => {
    const old = {
      ...state({ providerId: 'hsr.codes-pg', label: 'PocketGamer' }),
      sourceUpdated: '2020-01-01T00:00:00.000Z'
    }
    render(<CodesView game="hsr" codes={[]} sources={[old]} />)
    expect(screen.getByText(/Source updated on/)).toBeTruthy()
    expect(screen.getByText('Possibly outdated')).toBeTruthy()
  })
  it('retired source shows stale warning', () => {
    const r = {
      ...state({ label: 'PocketGamer' }),
      sourceUpdated: new Date().toISOString(),
      retired: true
    }
    render(<CodesView game="hsr" codes={[]} sources={[r]} />)
    expect(screen.getByText('Possibly outdated')).toBeTruthy()
  })
  it('no state update or warning after unmount with pending timer', async () => {
    vi.useFakeTimers()
    try {
      vi.stubGlobal('navigator', { clipboard: { writeText: vi.fn().mockResolvedValue(undefined) } })
      const err = vi.spyOn(console, 'error').mockImplementation(() => {})
      const { unmount } = render(<CodesView game="hsr" codes={[code()]} sources={[]} />)
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Copy' }))
      })
      expect(screen.getByText('Copied')).toBeTruthy()
      expect(vi.getTimerCount()).toBe(1)
      unmount()
      expect(vi.getTimerCount()).toBe(0)
      await vi.advanceTimersByTimeAsync(3000)
      expect(err).not.toHaveBeenCalled()
      err.mockRestore()
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('AccountView', () => {
  it('typed UID is kept when showcase arrives later', () => {
    const { rerender } = render(<AccountView game="hsr" showcase={null} state={null} />)
    fireEvent.change(screen.getByLabelText('UID'), { target: { value: '123456789' } })
    rerender(<AccountView game="hsr" showcase={showcase} state={null} />)
    expect((screen.getByLabelText('UID') as HTMLInputElement).value).toBe('123456789')
  })
  it('UID field syncs when showcase arrives after mount', () => {
    const { rerender } = render(<AccountView game="hsr" showcase={null} state={null} />)
    rerender(<AccountView game="hsr" showcase={showcase} state={null} />)
    expect((screen.getByLabelText('UID') as HTMLInputElement).value).toBe('700000000')
  })
  it('invalid UID shows error and does not link', () => {
    render(<AccountView game="hsr" showcase={null} state={null} />)
    fireEvent.change(screen.getByLabelText('UID'), { target: { value: '12' } })
    fireEvent.click(screen.getByRole('button', { name: 'Link' }))
    expect(screen.getByText('Invalid UID')).toBeTruthy()
    expect(hub.linkAccount).not.toHaveBeenCalled()
  })
  it('valid UID links', async () => {
    render(<AccountView game="hsr" showcase={null} state={null} />)
    fireEvent.change(screen.getByLabelText('UID'), { target: { value: '700000000' } })
    fireEvent.click(screen.getByRole('button', { name: 'Link' }))
    await waitFor(() => expect(hub.linkAccount).toHaveBeenCalledWith('hsr', '700000000'))
  })
  it('says when the showcase was read but could not be saved', async () => {
    const error = 'it could not be saved'
    hub.linkAccount.mockResolvedValue({
      state: state({ providerId: 'hsr.account', kind: 'account', label: 'Mihomo', error }),
      data: showcase
    })
    render(<AccountView game="hsr" showcase={null} state={null} />)
    fireEvent.change(screen.getByLabelText('UID'), { target: { value: '700000000' } })
    fireEvent.click(screen.getByRole('button', { name: 'Link' }))
    expect((await screen.findByRole('alert')).textContent).toBe(error)
  })
  it('another UID that cannot be read leaves the showcase shown, its source and its date', async () => {
    const { applySource, getState } = await import('../../src/renderer/src/store')
    const before = state({ providerId: 'hsr.account', kind: 'account', label: 'Mihomo' })
    applySource(before, showcase)
    hub.linkAccount.mockResolvedValue({
      state: state({ ...before, state: 'error', fetchedAt: undefined, error: 'wrong UID' }),
      data: null
    })
    render(<AccountView game="hsr" showcase={showcase} state={before} />)
    expect(screen.getByText(/UID 700000000/)).toBeTruthy()
    fireEvent.change(screen.getByLabelText('UID'), { target: { value: '123456789' } })
    fireEvent.click(screen.getByRole('button', { name: 'Link' }))
    expect((await screen.findByRole('alert')).textContent).toBe('wrong UID')
    expect(getState().sources['hsr.account']).toEqual(before)
  })
  it('without a showcase the reason is shown, also in the badge when there is a copy', () => {
    const error = 'Empty or private showcase: add characters'
    const failed = state({
      providerId: 'hsr.account',
      kind: 'account',
      label: 'Mihomo',
      state: 'error',
      fetchedAt: undefined,
      error
    })
    const { unmount } = render(<AccountView game="hsr" showcase={null} state={failed} />)
    expect(screen.getByText(error)).toBeTruthy()
    expect(screen.queryByText('No account linked.')).toBeNull()
    unmount()
    render(
      <AccountView
        game="hsr"
        showcase={showcase}
        state={{ ...failed, state: 'saved', fetchedAt: '2026-12-10T10:00:00.000Z' }}
      />
    )
    expect(screen.getByText(`Copy from 10/12/2026. ${error}`)).toBeTruthy()
  })
  it('shows grid with badge and opens equip on click', async () => {
    render(
      <AccountView
        game="hsr"
        showcase={showcase}
        state={state({ label: 'Mihomo', kind: 'account' })}
      />
    )
    expect(screen.getByText('Mihomo')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: new RegExp(kafka.name) }))
    expect(await screen.findByText(kafka.lightCone!.name)).toBeTruthy()
    expect(hub.getBuild).toHaveBeenCalledWith('hsr', '1005')
  })
})

describe('shell button classes', () => {
  const classOf = (name: string | RegExp): string => screen.getByRole('button', { name }).className

  it('Redeem and Link are primary, Copy and the characters are quiet', () => {
    render(<CodesView game="hsr" codes={[code()]} sources={[]} />)
    render(<AccountView game="hsr" showcase={showcase} state={null} />)
    expect(classOf('Redeem')).toBe('shell-button primary')
    expect(classOf('Link')).toBe('shell-button primary')
    expect(classOf('Copy')).toBe('shell-button')
    expect(classOf(new RegExp(kafka.name))).toBe('shell-button')
  })
})

describe('EquipPanel set matching', () => {
  const worn = (names: string[]): ShowcaseCharacter => ({
    ...kafka,
    sets: names.map((name) => ({ name, num: 2 }))
  })
  it('ignores casing, apostrophes and leading "The"', () => {
    render(
      <EquipPanel
        character={worn(['The Ashblazing Grand Duke'])}
        recommended={build([variant('A', ['ashblazing grand duke'])])}
      />
    )
    expect(screen.queryByText('Different set from the recommended build')).toBeNull()
    cleanup()
    render(
      <EquipPanel
        character={worn(['Musketeer of Wild Wheat'])}
        recommended={build([variant('A', ['MUSKETEER OF WILD WHEAT'])])}
      />
    )
    expect(screen.queryByText('Different set from the recommended build')).toBeNull()
    cleanup()
    render(
      <EquipPanel
        character={worn(['Duran, Dynasty of Running Wolves'])}
        recommended={build([variant('A', ['Duran Dynasty of Running Wolves'])])}
      />
    )
    expect(screen.queryByText('Different set from the recommended build')).toBeNull()
  })
  it('empty recommended sets: no warning, shows missing text', () => {
    render(<EquipPanel character={kafka} recommended={build([variant('A', [])])} />)
    expect(screen.queryByText('Different set from the recommended build')).toBeNull()
    expect(screen.getByText('Recommended sets: not listed by the source')).toBeTruthy()
  })
})

describe('EquipPanel', () => {
  it('warns when no worn set is in the recommended build', () => {
    render(
      <EquipPanel
        character={kafka}
        recommended={build([variant('Main', ['Prisoner in Deep Confinement'])])}
      />
    )
    expect(screen.getByText('Different set from the recommended build')).toBeTruthy()
    expect(screen.getByText('Recommended build')).toBeTruthy()
    expect(screen.getAllByTestId('relic')).toHaveLength(6)
    expect(screen.getByText('Band of Sizzling Thunder')).toBeTruthy()
    expect(screen.getByText('13.7%')).toBeTruthy()
  })
  it('no warning when a worn set matches', () => {
    render(
      <EquipPanel
        character={kafka}
        recommended={build([variant('Main', ['Band of Sizzling Thunder'])])}
      />
    )
    expect(screen.queryByText('Different set from the recommended build')).toBeNull()
  })
  it('variants: selector, no warning if another variant matches', () => {
    render(
      <EquipPanel
        character={kafka}
        recommended={build([
          variant('DoT', ['Prisoner in Deep Confinement']),
          variant('Alt', ['Band of Sizzling Thunder'])
        ])}
      />
    )
    expect(screen.queryByText('Different set from the recommended build')).toBeNull()
    expect(screen.getByRole('button', { name: 'DoT' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Alt' }))
    expect(screen.getAllByText(/Band of Sizzling Thunder/).length).toBeGreaterThan(0)
  })
  it('old build without variants uses top-level fields as "Build"', () => {
    const b = {
      ...build([variant('x', ['Band of Sizzling Thunder'])]),
      variants: undefined
    } as unknown as Build
    render(<EquipPanel character={kafka} recommended={b} />)
    expect(screen.queryByText('Different set from the recommended build')).toBeNull()
  })
  it.each(['list', 'table'] as const)('a relic without substats says so (%s)', (relicLayout) => {
    const bare = { ...kafka, relics: [{ ...kafka.relics[0], subs: [] }] }
    const { container } = render(
      <EquipPanel
        character={bare}
        recommended={build([variant('A', ['S'])])}
        relicLayout={relicLayout}
      />
    )
    const relics = container.querySelector(relicLayout === 'table' ? '.relic-table' : '.relics')!
    expect(relics.textContent).toContain('not listed by the source')
  })
  it('without build shows missing text', () => {
    render(<EquipPanel character={kafka} recommended={null} />)
    expect(screen.getByText('not listed by the source')).toBeTruthy()
  })
})
