/** Signs drawn by the app, in the colour of the text around them. */
const SHAPES = {
  gem: 'M6 4h12l3 5-9 11L3 9zM3 9h18M9 9l3 11 3-11-3-5z',
  coin: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 8l4 4-4 4-4-4z',
  energy: 'M13 3 5 14h6l-1 7 9-12h-6z',
  calendar: 'M4 6h16v14H4zM4 10h16M8 3v5M16 3v5M8 15l3 2 5-4',
  gift: 'M4 11h16v9H4zM3 7h18v4H3zM12 7v13M12 7C8 7 7 3 9 3s3 4 3 4 1-4 3-4 1 4-3 4',
  chest: 'M3 11h18v8H3zM3 11c0-4 2-6 5-6h8c3 0 5 2 5 6M10 10h4v5h-4z',
  shop: 'M4 10v10h16V10M3 10l2-6h14l2 6zM9 20v-6h6v6',
  quest: 'M6 3h12v18l-6-4-6 4zM9 8h6M9 12h6',
  battle: 'M4 4l12 12M20 4 8 16M13 19l6-6M5 13l6 6M4 20l3-3M20 20l-3-3',
  material: 'M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9',
  growth: 'M4 20h16M6 16v-4M11 16V9M16 16V5M13 7l3-3 3 3',
  person: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4 21c0-5 4-7 8-7s8 2 8 7',
  clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l4 2',
  star: 'M12 3l3 6 6 1-4.500 4.500 1 6.500L12 18l-5.500 3 1-6.500L3 10l6-1z',
  ticket: 'M3 7h18v3a2 2 0 0 0 0 4v3H3v-3a2 2 0 0 0 0-4zM14 7v10',
  base: 'M3 20h18M5 20V9l7-5 7 5v11M10 20v-6h4v6',
  book: 'M12 6c-2-2-5-2-8-2v14c3 0 6 0 8 2 2-2 5-2 8-2V4c-3 0-6 0-8 2zM12 6v14'
} as const
export type Sign = keyof typeof SHAPES

/** What a heading is about; the first that fits. */
const ABOUT: [RegExp, Sign][] = [
  [/daily|dailies|weekly|log-?in|checklist|routine|errand/i, 'calendar'],
  [/regen|refresh|recover|recharg|over time|cooldown|reset/i, 'clock'],
  [/chest|treasure|explor|collect/i, 'chest'],
  [/shop|store|buy|purchase|exchange|trade|sell|outpost|pack\b/i, 'shop'],
  [/event|gift|code|reward|free|mail|trotter/i, 'gift'],
  [/level|upgrad|promot|growth|skill|reputation|trust/i, 'growth'],
  [/permit|pull|banner|headhunt|ticket|pass\b|recruit/i, 'ticket'],
  [/stamina|sanity|energy|power|battery|vitality|aether/i, 'energy'],
  [/mission|quest|story|commission|case\b|achievement|tutorial/i, 'quest'],
  [/battle|combat|boss|clear|universe|hall|fiction|shadow|dungeon|raid|annihilation/i, 'battle'],
  [/material|item|gear|essence|craft|farm/i, 'material'],
  [/base|infrastructure|factory|dorm/i, 'base'],
  [/character|operator|agent|friend/i, 'person'],
  [/jade|crystal|polychrome|oroberyl|orundum|originite|dia\b|gem/i, 'gem'],
  [/credit|denny|dennies|gold|lmd|cred|bill|coin|currenc|money|certificate/i, 'coin'],
  [/best|priorit|optimal|tip|first/i, 'star']
]
// Not a component, but what this one draws.
// eslint-disable-next-line react-refresh/only-export-components
export const signFor = (title: string): Sign =>
  ABOUT.find(([words]) => words.test(title))?.[1] ?? 'book'

export function GuideIcon({ sign }: { sign: Sign }): React.JSX.Element {
  return (
    <svg className="guide-sign" viewBox="0 0 24 24" aria-hidden="true">
      <path d={SHAPES[sign]} />
    </svg>
  )
}
