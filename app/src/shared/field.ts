import type { Card } from './read-cards'

/** Follows who is in the row of cards and who is on the field, from one look at the screen to the next. */

/** The row from the right. null: something is there, or covers it, and it was not recognised. */
export type Row = (Card | null)[]

interface Held extends Card {
  /** place in the row, from the right */
  place: number
  /** points when it was last seen */
  dp: number | null
  /** looks since then */
  gone: number
}

export interface Field {
  /** everybody seen since the stage began */
  team: string[]
  hand: Map<string, Held>
  out: Set<string>
}
export type FieldEvent = { id: string; what: 'deployed' | 'left' }

export const EMPTY_FIELD: Field = { team: [], hand: new Map(), out: new Set() }

/** Looks without a card before it is gone. The cursor and the notes of the game may cover one for a moment. */
const GONE = 2
/** The first card of the row leaves no trace in the others: without points spent, this many. */
const GONE_FIRST = 20
/** Fewer points than this are not the cost of anybody. */
const COST = 3

export function look(
  f: Field,
  row: Row,
  dp: number | null
): { field: Field; events: FieldEvent[] } {
  const events: FieldEvent[] = []
  // whatever is left of the last card known is no card
  const length = row.findLastIndex((c) => c !== null) + 1
  const cards = row.slice(0, length)
  if (length === 0 && f.hand.size > 1) return { field: f, events }

  const team = [...f.team]
  const hand = new Map<string, Held>()
  const out = new Set(f.out)
  cards.forEach((card, place) => {
    if (!card) return
    if (!team.includes(card.id)) team.push(card.id)
    const before = f.hand.get(card.id)
    // it went on the field and left it between two looks
    if (card.state === 'cooling' && before && before.state !== 'cooling')
      events.push({ id: card.id, what: 'deployed' }, { id: card.id, what: 'left' })
    if (out.delete(card.id)) events.push({ id: card.id, what: 'left' })
    hand.set(card.id, { ...card, place, dp, gone: 0 })
  })
  const covered = cards.includes(null)
  for (const [id, held] of f.hand) {
    if (hand.has(id)) continue
    const first = held.place >= length
    const paid = dp !== null && held.dp !== null && held.dp - dp >= COST
    const gone = held.gone + 1
    // a card that is only covered leaves its place empty; the first one has nobody after it
    const left = covered && !first ? false : gone >= (first && !paid ? GONE_FIRST : GONE)
    if (left) {
      out.add(id)
      events.push({ id, what: 'deployed' })
    } else hand.set(id, { ...held, gone })
  }
  return { field: { team, hand, out }, events }
}
