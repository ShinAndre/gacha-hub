import type { GameId } from './types'

// Element colours (StarRailRes / Mihomo palette) and the dark on-colour. The only hard-coded colours outside the theme token files.
const ELEMENT_COLORS: Record<string, string> = {
  Fire: '#F84F36',
  Ice: '#47C7FD',
  Thunder: '#8872F1',
  Lightning: '#8872F1',
  Wind: '#00FF9C',
  Quantum: '#1C29BA',
  Imaginary: '#F4D258',
  Physical: '#FFFFFF',
  // Zenless Zone Zero, Endfield (names not used by Honkai Star Rail)
  Electric: '#2EB6FF',
  Ether: '#FE437E',
  Lumiflux: '#FFE9A8',
  Heat: '#FF623D',
  Cryo: '#21CDCB',
  Nature: '#AAC94A',
  // Silver Palace, Chaos Zero Nightmare: main colour of the icon of each
  Ignis: '#D85838',
  Alba: '#8898C8',
  Gravitas: '#9868E8',
  Glacies: '#68C8E8',
  Ferrugo: '#B82868',
  Fulmen: '#E8C848',
  Radiatio: '#28D878',
  Void: '#8838C8',
  Instinct: '#E88808',
  Justice: '#2878C8',
  Passion: '#C82858',
  Order: '#189868',
  Dark: '#B878F8',
  Light: '#E8B848',
  Water: '#48B8F8',
  // Wuthering Waves (names not used by the others)
  Aero: '#55E8B4',
  Electro: '#B46BFF',
  Fusion: '#F0744E',
  Glacio: '#41AEFB',
  Havoc: '#E649A6',
  Spectro: '#F8E56C',
  // OUTERPLANE (the others are above)
  Earth: '#58B868',
  // Fate/Grand Order: the Command Card of the Noble Phantasm
  Buster: '#EE4B3E',
  Arts: '#3F8CF0',
  Quick: '#43B649',
  // Limbus Company: the keyword an identity is built on, in the colour of its icon
  Burn: '#E8502C',
  Bleed: '#C8283C',
  Tremor: '#D8A838',
  Rupture: '#38B8A0',
  Sinking: '#4878D8',
  Poise: '#A8D8E8',
  Charge: '#48D0F0'
}
const FALLBACK = '#8872F1'
const LIGHT_TEXT = '#FFFFFF'
const DARK_TEXT = '#100E1A'

const lookup = (map: Record<string, string>, key: string | undefined): string | undefined =>
  key !== undefined && Object.hasOwn(map, key) ? map[key] : undefined

export function elementColor(element: string | undefined): string {
  return lookup(ELEMENT_COLORS, element) ?? FALLBACK
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a: number, b: number): number => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)

/** Text colour on an element-coloured background: whichever of white / dark has the higher contrast. */
export function onElementColor(element: string | undefined): string {
  const bg = luminance(elementColor(element))
  return contrast(bg, luminance(LIGHT_TEXT)) >= contrast(bg, luminance(DARK_TEXT))
    ? LIGHT_TEXT
    : DARK_TEXT
}

// StarRailRes internal values -> in-game English names, as the sources write them (display only; data keeps the source values).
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

/** Other games give the names shown in the game: a class called "Knight" there must stay "Knight". */
export const elementName = (e: string, game: GameId): string =>
  (game === 'hsr' ? lookup(ELEMENT_NAMES, e) : undefined) ?? e
export const pathName = (p: string, game: GameId): string =>
  (game === 'hsr' ? lookup(PATH_NAMES, p) : undefined) ?? p
