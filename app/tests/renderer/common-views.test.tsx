// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { Build, BuildVariant, Code, SourceState } from '../../src/shared/types'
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
const variant = (name: string, sets: string[]): BuildVariant => ({ name, weapons: ['W'], sets, planars: ['P'], mainStats: {}, subStats: [] })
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
    linkAccount: vi.fn(async () => ({ state: state({ providerId: 'hsr.account', kind: 'account', label: 'Mihomo' }), data: showcase })),
    getBuild: vi.fn(async () => ({ state: state({ kind: 'build' }), data: null }))
  }
  vi.stubGlobal('hub', hub)
  window.hub = hub as unknown as typeof window.hub
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('CodesView', () => {
  it('empty list shows "Nessun codice attivo"', () => {
    render(<CodesView codes={[]} sources={[state()]} />)
    expect(screen.getByText('Nessun codice attivo')).toBeTruthy()
    expect(screen.getByText('Hoyo')).toBeTruthy()
  })
  it('uncertain code shows "Incerto" and disagreeing sources', () => {
    render(<CodesView codes={[code({ status: 'uncertain', seenExpiredIn: ['Beebom'] })]} sources={[]} />)
    expect(screen.getByText('Incerto')).toBeTruthy()
    expect(screen.getByText(/Beebom/)).toBeTruthy()
  })
  it('shows sources, date and missing rewards text', () => {
    render(<CodesView codes={[code({ rewards: '' })]} sources={[]} />)
    expect(screen.getByText(/Hoyo, PocketGamer/)).toBeTruthy()
    expect(screen.getByText(/controllato il 10\/12\/2026/)).toBeTruthy()
    expect(screen.getByText('non indicato dalla fonte')).toBeTruthy()
  })
  it('Riscatta opens the redeem link', () => {
    render(<CodesView codes={[code()]} sources={[]} />)
    fireEvent.click(screen.getByRole('button', { name: 'Riscatta' }))
    expect(hub.openExternal).toHaveBeenCalledWith('https://hsr.hoyoverse.com/gift?code=ABC')
  })
  it('Copia: success then failure', async () => {
    const writeText = vi.fn().mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('no'))
    vi.stubGlobal('navigator', { clipboard: { writeText } })
    render(<CodesView codes={[code()]} sources={[]} />)
    fireEvent.click(screen.getByRole('button', { name: 'Copia' }))
    expect(await screen.findByText('Copiato')).toBeTruthy()
    expect(writeText).toHaveBeenCalledWith('ABC')
    fireEvent.click(screen.getByRole('button', { name: /Copi/ }))
    expect(await screen.findByText('Copia non riuscita')).toBeTruthy()
  })
})

describe('CodesView source dates', () => {
  it('old or retired source shows stale warning and source date', () => {
    const old = { ...state({ providerId: 'hsr.codes-pg', label: 'PocketGamer' }), sourceUpdated: '2020-01-01T00:00:00.000Z' }
    render(<CodesView codes={[]} sources={[old]} />)
    expect(screen.getByText(/Fonte aggiornata il/)).toBeTruthy()
    expect(screen.getByText('Possibile dato superato')).toBeTruthy()
  })
  it('retired source shows stale warning', () => {
    const r = { ...state({ label: 'PocketGamer' }), sourceUpdated: new Date().toISOString(), retired: true }
    render(<CodesView codes={[]} sources={[r]} />)
    expect(screen.getByText('Possibile dato superato')).toBeTruthy()
  })
  it('no state update or warning after unmount with pending timer', async () => {
    vi.useFakeTimers()
    try {
      vi.stubGlobal('navigator', { clipboard: { writeText: vi.fn().mockResolvedValue(undefined) } })
      const err = vi.spyOn(console, 'error').mockImplementation(() => {})
      const { unmount } = render(<CodesView codes={[code()]} sources={[]} />)
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Copia' }))
      })
      expect(screen.getByText('Copiato')).toBeTruthy()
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
    fireEvent.click(screen.getByRole('button', { name: 'Collega' }))
    expect(screen.getByText('UID non valido')).toBeTruthy()
    expect(hub.linkAccount).not.toHaveBeenCalled()
  })
  it('valid UID links', async () => {
    render(<AccountView game="hsr" showcase={null} state={null} />)
    fireEvent.change(screen.getByLabelText('UID'), { target: { value: '700000000' } })
    fireEvent.click(screen.getByRole('button', { name: 'Collega' }))
    await waitFor(() => expect(hub.linkAccount).toHaveBeenCalledWith('hsr', '700000000'))
  })
  it('shows grid with badge and opens equip on click', async () => {
    render(<AccountView game="hsr" showcase={showcase} state={state({ label: 'Mihomo', kind: 'account' })} />)
    expect(screen.getByText('Mihomo')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: new RegExp(kafka.name) }))
    expect(await screen.findByText(kafka.lightCone!.name)).toBeTruthy()
    expect(hub.getBuild).toHaveBeenCalledWith('hsr', '1005')
  })
})

describe('EquipPanel set matching', () => {
  const worn = (names: string[]) => ({ ...kafka, sets: names.map((name) => ({ name, num: 2 })) })
  it('ignores casing, apostrophes and leading "The"', () => {
    render(<EquipPanel character={worn(["The Ashblazing Grand Duke"])} recommended={build([variant('A', ["ashblazing grand duke"])])} />)
    expect(screen.queryByText('Set diverso dalla build consigliata')).toBeNull()
    cleanup()
    render(<EquipPanel character={worn(["Musketeer of Wild Wheat"])} recommended={build([variant('A', ["MUSKETEER OF WILD WHEAT"])])} />)
    expect(screen.queryByText('Set diverso dalla build consigliata')).toBeNull()
    cleanup()
    render(<EquipPanel character={worn(["Duran, Dynasty of Running Wolves"])} recommended={build([variant('A', ["Duran Dynasty of Running Wolves"])])} />)
    expect(screen.queryByText('Set diverso dalla build consigliata')).toBeNull()
  })
  it('empty recommended sets: no warning, shows missing text', () => {
    render(<EquipPanel character={kafka} recommended={build([variant('A', [])])} />)
    expect(screen.queryByText('Set diverso dalla build consigliata')).toBeNull()
    expect(screen.getByText('Set consigliati: non indicato dalla fonte')).toBeTruthy()
  })
})

describe('EquipPanel', () => {
  it('warns when no worn set is in the recommended build', () => {
    render(<EquipPanel character={kafka} recommended={build([variant('Main', ['Prisoner in Deep Confinement'])])} />)
    expect(screen.getByText('Set diverso dalla build consigliata')).toBeTruthy()
    expect(screen.getByText('Build consigliata')).toBeTruthy()
    expect(screen.getAllByTestId('relic')).toHaveLength(6)
    expect(screen.getByText('Band of Sizzling Thunder')).toBeTruthy()
    expect(screen.getByText('13.7%')).toBeTruthy()
  })
  it('no warning when a worn set matches', () => {
    render(<EquipPanel character={kafka} recommended={build([variant('Main', ['Band of Sizzling Thunder'])])} />)
    expect(screen.queryByText('Set diverso dalla build consigliata')).toBeNull()
  })
  it('variants: selector, no warning if another variant matches', () => {
    render(<EquipPanel character={kafka} recommended={build([variant('DoT', ['Prisoner in Deep Confinement']), variant('Alt', ['Band of Sizzling Thunder'])])} />)
    expect(screen.queryByText('Set diverso dalla build consigliata')).toBeNull()
    expect(screen.getByRole('button', { name: 'DoT' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Alt' }))
    expect(screen.getAllByText(/Band of Sizzling Thunder/).length).toBeGreaterThan(0)
  })
  it('old build without variants uses top-level fields as "Build"', () => {
    const b = { ...build([variant('x', ['Band of Sizzling Thunder'])]), variants: undefined } as unknown as Build
    render(<EquipPanel character={kafka} recommended={b} />)
    expect(screen.queryByText('Set diverso dalla build consigliata')).toBeNull()
  })
  it('without build shows missing text', () => {
    render(<EquipPanel character={kafka} recommended={null} />)
    expect(screen.getByText('non indicato dalla fonte')).toBeTruthy()
  })
})
