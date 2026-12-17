import type { Character } from './types'

export function normalizeName(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]/g, '')
}

// alias normalizzato -> nome canonico normalizzato (nome in StarRailRes).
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

export function matchCharacter(
  name: string,
  chars: Character[],
  aliases: Record<string, string> = {}
): Character | null {
  const key = normalizeName(name)
  if (!key) return null
  const direct = chars.find((c) => normalizeName(c.name) === key)
  if (direct) return direct
  if (!Object.hasOwn(aliases, key)) return null
  const canonical = aliases[key]
  return chars.find((c) => normalizeName(c.name) === canonical) ?? null
}
