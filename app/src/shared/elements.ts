// Element colours (StarRailRes / Mihomo palette). The only hard-coded colours outside the theme token files.
const ELEMENT_COLORS: Record<string, string> = {
  Fire: '#F84F36',
  Ice: '#47C7FD',
  Thunder: '#8872F1',
  Lightning: '#8872F1',
  Wind: '#00FF9C',
  Quantum: '#1C29BA',
  Imaginary: '#F4D258',
  Physical: '#FFFFFF'
}
const FALLBACK = '#8872F1'

export function elementColor(element: string | undefined): string {
  return (element && ELEMENT_COLORS[element]) || FALLBACK
}

// StarRailRes internal names -> in-game (English) names, as the guide sources use them.
const ELEMENT_NAMES: Record<string, string> = { Thunder: 'Lightning' }
const PATH_NAMES: Record<string, string> = {
  Warrior: 'Destruction',
  Rogue: 'The Hunt',
  Mage: 'Erudition',
  Shaman: 'Harmony',
  Warlock: 'Nihility',
  Knight: 'Preservation',
  Priest: 'Abundance',
  Memory: 'Remembrance'
}

export const elementName = (e: string): string => ELEMENT_NAMES[e] ?? e
export const pathName = (p: string): string => PATH_NAMES[p] ?? p
