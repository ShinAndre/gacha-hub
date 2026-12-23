// The wait between asking YouTube for a song and hearing it. One record, replaced and never changed, so that
// several messages of the player can follow each other before React renders.

export interface Attempt {
  /** a new one starts the time again */
  id: number
  /** song YouTube was on when another was asked for: what it reports before leaving it is about that one */
  from: number | null
  /** asked for with Next or Previous during a pause, so it counts although the music is paused */
  moving: boolean
  /** the player has reported some state, for example loading or an advert */
  alive: boolean
  /** a state came while YouTube still named the song before: it may have been about the new one already */
  early: boolean
  /** it has taken too long: the user is told */
  late: boolean
}

/** ms without any word from the player, and ms when it did answer */
export const SILENT = 15_000
export const SLOW = 45_000

/** `reported` is the place in the playlist that YouTube last named */
export function begin(
  id: number,
  target: number,
  reported: number | null,
  moving: boolean
): Attempt {
  return {
    id,
    from: target === reported ? null : reported,
    moving,
    alive: false,
    early: false,
    late: false
  }
}

const isAbout = (a: Attempt, reported: number | null): boolean =>
  a.from === null || a.from !== reported

/** The player reported a state other than playing. */
export function answered(a: Attempt | null, reported: number | null): Attempt | null {
  if (!a || a.alive) return a
  return isAbout(a, reported) ? { ...a, alive: true, late: false } : { ...a, early: true }
}

/** YouTube has named another song than `before`. Null when that is not the step this wait was for. */
export function arrived(a: Attempt | null, before: number | null): Attempt | null {
  if (!a || a.from !== before) return null
  return { ...a, from: null, alive: a.alive || a.early, late: a.late && !a.early }
}

/** The player reported playing, or a pause that lasts: the wait is over if that is about the song asked for. */
export function ended(a: Attempt | null, reported: number | null): Attempt | null {
  return a && isAbout(a, reported) ? null : a
}

/** SILENT or SLOW ms have passed. */
export function timeUp(a: Attempt | null, after: number): Attempt | null {
  return a && (after === SLOW || !a.alive) ? { ...a, late: true } : a
}
