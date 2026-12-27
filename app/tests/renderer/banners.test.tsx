// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { BannersView } from '../../src/renderer/src/components/BannersView'
import { planBanners, type BannerReport } from '../../src/shared/banners'
import type { Character, SourceState } from '../../src/shared/types'

afterEach(cleanup)
const NOW = '2026-12-27T21:00:00Z'
const state: SourceState = {
  providerId: 'hsr.banners.gachagg',
  kind: 'banners',
  label: 'gacha.gg',
  state: 'fresh'
}
const dated: BannerReport = {
  source: 'gacha.gg',
  past: ['Pearl'],
  announced: [],
  banners: [
    { people: [{ name: 'Ended' }], start: '2026-12-01', end: '2026-12-26' },
    { people: [{ name: 'Robin' }], start: '2026-12-22', end: '2026-12-27', rerun: true },
    { people: [{ name: 'Someone' }], title: 'Later' },
    {
      people: [{ name: 'Newcomer', skills: [{ name: 'Strike', kind: 'Ultimate', text: 'Hits.' }] }],
      start: '2027-01-13'
    }
  ]
}
const shown = (name: string, on: string): BannerReport['announced'][number] => ({
  name,
  on,
  link: `https://www.hoyolab.com/article/${name}`
})
const official: BannerReport = {
  source: 'HoYoLAB',
  official: true,
  past: [],
  banners: [],
  announced: [
    shown('Hearthlorn', '2026-12-12'),
    shown('Newcomer', '2026-12-12'),
    shown('Pearl', '2026-12-01'),
    shown('Aha', '2026-09-15'),
    shown('Forgotten', '2026-01-01')
  ]
}

it('sorts the banners by the day it is, whatever the source called them', () => {
  const plan = planBanners(
    [dated, official],
    '2026-12-27',
    (n) => n === 'Aha' || n === 'Hearthlorn'
  )
  expect(plan.next.map((b) => b.people[0].name)).toEqual(['Newcomer', 'Someone'])
  expect(plan.now.map((b) => b.people[0].name)).toEqual(['Robin'])
  // on a banner, past, known for long and too old are left out; one the app knows early stays
  expect(plan.announced.map((a) => a.name)).toEqual(['Hearthlorn'])
  const later = planBanners([dated], '2027-01-13')
  expect(later.now.map((b) => b.people[0].name)).toEqual(['Newcomer'])
})

it('shows days, "to be announced", abilities and the page of the known ones', () => {
  const openExternal = vi.fn(async () => {})
  Object.assign(window, { hub: { openExternal } })
  const onOpen = vi.fn()
  const robin = { id: '1309', game: 'hsr', name: 'Robin', rarity: 5, icon: 'i', art: 'a' }
  render(
    <BannersView
      game="hsr"
      sources={[
        { state, report: dated },
        { state: { ...state, providerId: 'hsr.banners.hoyolab' }, report: official }
      ]}
      characters={[robin as Character]}
      now={NOW}
      onOpen={onOpen}
    />
  )
  expect(screen.getByText('13 January 2027 · starts in 17 days')).toBeTruthy()
  expect(screen.getByText('Until 27 December 2026 · ends today')).toBeTruthy()
  // Someone, Hearthlorn and Aha, whom this roster does not have
  expect(screen.getAllByText('Date to be announced')).toHaveLength(3)
  expect(screen.getByText('Abilities of Newcomer')).toBeTruthy()
  expect(screen.getByText('Hits.')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Robin' }))
  expect(onOpen).toHaveBeenCalledWith('1309')
  fireEvent.click(screen.getAllByRole('button', { name: 'Open the announcement' })[0])
  expect(openExternal).toHaveBeenCalledWith('https://www.hoyolab.com/article/Newcomer')
})

it('joins what others expect to what the game announced, and says who expects it', () => {
  const link = 'https://game8.co/x'
  const others: BannerReport = {
    source: 'Game8',
    past: [],
    banners: [],
    announced: [
      { name: 'Hearthlorn', expected: '2027-02-24', version: '5.0, phase 2', facts: 'Ice', link },
      { name: 'Rumour', link },
      { name: 'Out Already', expected: '2026-12-02', link },
      { name: 'In The App', link }
    ]
  }
  for (const reports of [
    [official, others],
    [others, official]
  ]) {
    const plan = planBanners(reports, '2026-12-27', (n) => n === 'In The App' || n === 'Aha')
    expect(plan.announced.map((a) => a.name)).toEqual(['Hearthlorn', 'Newcomer', 'Pearl', 'Rumour'])
    expect(plan.announced[0]).toMatchObject({
      official: true,
      by: 'Game8',
      expected: '2027-02-24',
      link: 'https://www.hoyolab.com/article/Hearthlorn'
    })
  }
  render(
    <BannersView
      game="hsr"
      sources={[{ state, report: others }]}
      characters={[]}
      now={NOW}
      onOpen={() => {}}
    />
  )
  expect(screen.getByText('Expected 24 February 2027 (version 5.0, phase 2)')).toBeTruthy()
  expect(screen.getAllByText('Reported by Game8').length).toBeGreaterThan(0)
  expect(screen.queryByText('Announced by the game')).toBeNull()
})
