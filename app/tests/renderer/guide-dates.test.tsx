// @vitest-environment jsdom
import { afterEach, expect, it } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import { FarmingView } from '../../src/renderer/src/components/FarmingView'

afterEach(cleanup)

it('a page without a date says when the app read it, if it knows', () => {
  const page = {
    topic: 'premium' as const,
    sections: [{ level: 2 as const, title: 'A', text: 'B' }]
  }
  const guide = {
    source: 'GamePress',
    pages: [
      { ...page, title: 'Dated', url: 'https://x/1', sourceUpdated: '2026-12-01T00:00:00.000Z' },
      { ...page, title: 'Read', url: 'https://x/2', readAt: '2026-12-26T11:00:00.000Z' },
      { ...page, title: 'Neither', url: 'https://x/3' }
    ]
  }
  const { container } = render(
    <FarmingView
      guide={guide}
      materials={null}
      index={null}
      firstTopic={() => 'premium'}
      onTopic={() => undefined}
      onStage={() => undefined}
    />
  )
  expect([...container.querySelectorAll('summary small')].map((s) => s.textContent)).toEqual([
    'Updated 01/12/2026',
    'Read on 26/12/2026',
    'No date on the page'
  ])
})
