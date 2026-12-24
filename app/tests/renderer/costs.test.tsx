// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { CostsView } from '../../src/renderer/src/components/CostsView'
import { COSTS_VERSION, type Costs } from '../../src/shared/costs'
import type { SourceState } from '../../src/shared/types'

afterEach(cleanup)
const state = (more: Partial<SourceState> = {}): SourceState => ({
  providerId: 'hsr.costs.1',
  kind: 'costs',
  label: 'gacha.gg (costs)',
  state: 'fresh',
  ...more
})
const costs: Costs = {
  version: COSTS_VERSION,
  characterId: '1',
  goal: 'level 80, with every trace',
  parts: [
    { name: 'Levels', items: [{ name: 'Credit', count: 580000 }] },
    { name: 'Ascension', items: [{ name: 'Credit', count: 308000 }] },
    { name: 'Star-up', items: [{ name: 'Bio-Chip', count: 660 }], copies: true }
  ],
  notes: ['A note.'],
  sources: [
    { label: 'gacha.gg', url: 'https://www.gacha.gg/a' },
    { label: 'gacha.gg', url: 'https://www.gacha.gg/b' }
  ]
}

it('shows the total, each part, and apart what is paid with copies', () => {
  const openExternal = vi.fn(async () => {})
  Object.assign(window, { hub: { openExternal } })
  render(<CostsView costs={costs} state={state()} />)
  expect(document.querySelector('.costs-total')?.textContent).toBe('Credit888,000')
  expect(screen.getByText(/From level 1 to: level 80, with every trace\./)).toBeTruthy()
  expect([...document.querySelectorAll('.costs-parts h4')].map((h) => h.textContent)).toEqual([
    'Levels',
    'Ascension'
  ])
  expect(document.querySelector('.costs-copies')?.textContent).toContain('660')
  expect(screen.getByText('A note.')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Open on gacha.gg (levels)' }))
  expect(openExternal).toHaveBeenCalledWith('https://www.gacha.gg/b')
})
it('of who takes nothing, says only that', () => {
  const none = { ...costs, goal: 'Elite 2', parts: [], notes: ['Nothing to spend.'] }
  render(<CostsView costs={none} state={state()} />)
  expect(document.querySelector('.costs-goal')?.textContent).toBe('To: Elite 2.')
  expect(screen.getByText('Nothing to spend.')).toBeTruthy()
  expect(document.querySelector('.costs-items')).toBeNull()
})
it('says what it is doing and what is missing', () => {
  const { rerender } = render(<CostsView costs={null} state={null} />)
  expect(screen.getByRole('status').textContent).toBe('Adding up the resources…')
  rerender(<CostsView costs={null} state={state({ state: 'error', errorCode: 'not-found' })} />)
  expect(screen.getByRole('status').textContent).toContain('do not have the costs')
  rerender(<CostsView costs={null} state={state({ state: 'error', errorCode: 'layout' })} />)
  expect(screen.getByRole('status').textContent).toContain('could not be read')
  rerender(<CostsView costs={null} state={state({ state: 'error', errorCode: 'disabled' })} />)
  expect(document.querySelector('.costs')).toBeNull()
})
