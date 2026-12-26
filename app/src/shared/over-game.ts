import type { GameId } from './types'

/**
 * Games with the window of the cards, and what their terms say about programs like it. Left out on purpose: Endfield, whose
 * terms forbid every program that is not authorised; OUTERPLANE, which does the same and bans for good at the first one;
 * Wuthering Waves and Silver Palace, with a very strict anti-cheat; Fate/Grand Order, which is only on phones.
 */
const TERMS = {
  lc: 'The terms of Project Moon forbid changing the game and adding programs to it, and macros are punished. Windows like this one are not mentioned: using it is at your own risk.',
  czn: 'The rules of Smilegate forbid macros and programs that change the game or make it play abnormally. Windows like this one are not mentioned: using it is at your own risk.'
} as const satisfies Partial<Record<GameId, string>>

export type CardGame = keyof typeof TERMS
export const CARD_GAMES = Object.keys(TERMS) as CardGame[]
export const isCardGame = (game: GameId): game is CardGame => Object.hasOwn(TERMS, game)
export const termsOf = (game: CardGame): string => TERMS[game]

/** Characters kept in the window. */
export const MOST_CARDS = 12
