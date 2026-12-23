import type { Character } from '../../../shared/types'

const IMAGES = 'https://raw.githubusercontent.com/yuanyan3060/ArknightsGameResource/main'
/** About 75% of the 420 operators of December 2026. */
const MIN_CHARACTERS = 315

// Internal names -> names shown in the game.
const CLASSES: Record<string, string> = {
  PIONEER: 'Vanguard',
  WARRIOR: 'Guard',
  TANK: 'Defender',
  SNIPER: 'Sniper',
  CASTER: 'Caster',
  MEDIC: 'Medic',
  SUPPORT: 'Supporter',
  SPECIAL: 'Specialist'
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

/**
 * character_table.json (object keyed by id) -> the operators a player can have. Summons and traps have another
 * kind of id, reserve and story units are marked as not obtainable. Only the fields the app shows are kept.
 * Highest rarity first, then the order of the file: it has no release dates (`sortIndex` is alphabetical and the
 * numbers of the ids run in separate series).
 * Throws, so that the old cache is kept, with fewer than 315 operators or when most have no known rarity or class.
 */
export function parseAkCharacters(table: unknown): Character[] {
  const list: Character[] = []
  for (const [id, raw] of Object.entries(isRecord(table) ? table : {})) {
    if (!id.startsWith('char_') || !isRecord(raw) || raw.isNotObtainable !== false) continue
    if (typeof raw.name !== 'string' || !raw.name) continue
    const { profession } = raw
    const path =
      typeof profession === 'string' && Object.hasOwn(CLASSES, profession)
        ? CLASSES[profession]
        : undefined
    list.push({
      id,
      game: 'ak',
      name: raw.name,
      rarity: Number(/^TIER_([1-6])$/.exec(String(raw.rarity))?.[1] ?? 0),
      ...(path ? { path } : {}),
      icon: `${IMAGES}/avatar/${id}.png`,
      // half a figure for the cards, the whole one for the page of the operator
      art: `${IMAGES}/portrait/${id}_1.png`,
      portrait: `${IMAGES}/skin/${id}_1b.png`
    })
  }
  if (list.length < MIN_CHARACTERS)
    throw new Error(
      `Arknights: ${list.length} operators, expected at least ${MIN_CHARACTERS} (format changed?)`
    )
  const incomplete = list.filter((c) => !c.rarity || !c.path).length
  if (incomplete > list.length / 2)
    throw new Error(
      `Arknights: ${incomplete} of ${list.length} operators without rarity or class (format changed?)`
    )
  return list.sort((a, b) => b.rarity - a.rarity)
}
