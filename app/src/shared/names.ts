import type { Character } from './types'

export function normalizeName(s: string): string {
  return s
    .toLowerCase()
    .replace(/ł/g, 'l') // a letter of its own: NFD does not split it
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]/g, '')
}

/** Whether any of some names has the text searched for; null when nothing is. */
export function nameSearch(text: string): ((names: readonly string[]) => boolean) | null {
  if (!text.trim()) return null
  const wanted = normalizeName(text)
  return (names) => wanted !== '' && names.some((n) => normalizeName(n).includes(wanted))
}

/** The same for every spelling of a name; names in other scripts stay as they are. */
export const nameKey = (name: string): string => normalizeName(name) || name

/** Stands for a character whose name the page does not give: the app shows it, without a character, in its tier. */
export const MISSING_NAME = 'Name missing at the source'

// normalised alias -> normalised canonical name (the StarRailRes name).
// Prydwen "March 7th • The Hunt" needs no alias: parseCharacters names id 1224 "March 7th (The Hunt)".
export const HSR_ALIASES: Record<string, string> = {
  // Prydwen "Aha" = StarRailRes "Aeon ★ Aha"
  aha: 'aeonaha',
  // Prydwen "March 7th • Evernight" = StarRailRes "Evernight" (March 7th's Remembrance form)
  march7thevernight: 'evernight',
  // Prydwen "Tingyun • Fugue" = StarRailRes "Fugue"
  tingyunfugue: 'fugue',
  // Game8 and Beebom name Himeko/Robin/Aventurine/Dan Heng variants with a space or an element-less name
  nova: 'himekonova',
  summeretto: 'robinsummeretto',
  robinsumerreto: 'robinsummeretto', // typo on Beebom
  waveflair: 'aventurinewaveflair',
  permansorterrae: 'danhengpermansorterrae',
  imbibitorlunae: 'danhengimbibitorlunae',
  topaz: 'topaznumby',
  // Game8 "Nihilux - Aha"
  nihiluxaha: 'aeonaha',
  // March 7th: Game8 "(Imaginary)" and Beebom "Hunt March 7th" = The Hunt form; Beebom "Preservation March 7th" = base
  march7thimaginary: 'march7ththehunt',
  huntmarch7th: 'march7ththehunt',
  preservationmarch7th: 'march7th',
  // Trailblazer: Game8 names forms by element, Beebom by path; StarRailRes by path.
  // Plain "Trailblazer" (Game8) is the default Physical/Destruction form.
  // HoYoWiki "Trailblazer - The Harmony"
  trailblazerthedestruction: 'trailblazerdestruction',
  trailblazerthepreservation: 'trailblazerpreservation',
  trailblazertheharmony: 'trailblazerharmony',
  trailblazer: 'trailblazerdestruction',
  trailblazerphysical: 'trailblazerdestruction',
  trailblazerfire: 'trailblazerpreservation',
  trailblazerimaginary: 'trailblazerharmony',
  trailblazerice: 'trailblazerremembrance',
  trailblazerlightning: 'trailblazerelation',
  destructiontrailblazer: 'trailblazerdestruction',
  preservationtrailblazer: 'trailblazerpreservation',
  harmonytrailblazer: 'trailblazerharmony',
  remembrancetrailblazer: 'trailblazerremembrance',
  elationtrailblazer: 'trailblazerelation'
}

/**
 * Finds characters by the name a source gives them: their own name first, then their other names, then the
 * alias table. `other`: found through one of their other names. Build it once for a whole list.
 */
export function characterFinder(
  chars: Character[],
  aliases: Record<string, string> = {}
): (name: string) => { character: Character; other: boolean } | null {
  const byName = new Map<string, { character: Character; other: boolean }>()
  const add = (name: string, character: Character, other: boolean): void => {
    const key = normalizeName(name)
    if (key && !byName.has(key)) byName.set(key, { character, other })
  }
  for (const c of chars) add(c.name, c, false)
  for (const c of chars) for (const a of c.aliases ?? []) add(a, c, true)
  return (name) => {
    const key = normalizeName(name)
    return (
      byName.get(key) ??
      (Object.hasOwn(aliases, key) ? byName.get(aliases[key]) : undefined) ??
      null
    )
  }
}

export function matchCharacter(
  name: string,
  chars: Character[],
  aliases: Record<string, string> = {}
): Character | null {
  return characterFinder(chars, aliases)(name)?.character ?? null
}
