import type {
  DropKind,
  Enemy,
  EnemyStats,
  Stage,
  StageGroup,
  StageIndex,
  StageMode
} from '../../../shared/guides'

const IMAGES = 'https://raw.githubusercontent.com/yuanyan3060/ArknightsGameResource/main'
/** About 75% of what there was in December 2026. */
const MIN = { campaign: 13, events: 60, stages: 1500, enemies: 1100, units: 300 }

type Json = Record<string, unknown>
const isRecord = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v)
const record = (v: unknown): Json => (isRecord(v) ? v : {})
const list = (v: unknown): Json[] => (Array.isArray(v) ? v.filter(isRecord) : [])
const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0)

/** The files of the game the index is made of. */
export const STAGE_FILES = {
  stages: 'en/gamedata/excel/stage_table.json',
  zones: 'en/gamedata/excel/zone_table.json',
  activities: 'en/gamedata/excel/activity_table.json',
  permanent: 'en/gamedata/excel/retro_table.json',
  items: 'en/gamedata/excel/item_table.json',
  handbook: 'en/gamedata/excel/enemy_handbook_table.json',
  enemies: 'en/gamedata/levels/enemydata/enemy_database.json',
  units: 'en/gamedata/excel/character_table.json',
  chineseUnits: 'cn/gamedata/excel/character_table.json'
} as const
export type StageFile = keyof typeof STAGE_FILES

/** Text of the game without its colour marks: "<@lv.item><Stun Generator></> Pay a cost" -> "Stun Generator: Pay a cost". */
export const plain = (v: unknown): string =>
  str(v)
    .replace(/<@[^>]*><([^<>]+)><\/>/g, '$1:')
    .replace(/<[@$][^>]*>|<\/>/g, '')
    .replace(/<([^<>]+)>/g, '$1')
    .replace(/\\n/g, '\n')
    .replace(/[^\S\n]+/g, ' ')
    .replace(/::/g, ':')
    .replace(/ *\n\s*/g, '\n')
    .trim()

const RATES: Record<string, string> = {
  ALWAYS: 'always',
  ALMOST: 'almost always',
  USUAL: 'often',
  OFTEN: 'sometimes',
  SOMETIMES: 'rarely'
}
const DROPS: Record<string, DropKind> = {
  ONCE: 'first',
  COMPLETE: 'first',
  NORMAL: 'regular',
  SPECIAL: 'special',
  ADDITIONAL: 'extra'
}
/** What a stage gives that the app can name. */
const DROP_TYPES = [
  'MATERIAL',
  'CARD_EXP',
  'GOLD',
  'DIAMOND',
  'CHAR',
  'ACTIVITY_ITEM',
  'TKT_RECRUIT'
]
const MODES: Record<string, StageMode> = { EASY: 'Story', NORMAL: 'Standard', TOUGH: 'Adverse' }

function readDrops(stage: Json): Stage['drops'] {
  const drops = new Map<string, Stage['drops'][number]>()
  for (const d of list(record(stage.stageDropInfo).displayDetailRewards)) {
    const id = str(d.id)
    const kind = DROPS[str(d.dropType)]
    if (!id || !kind || !DROP_TYPES.includes(str(d.type))) continue
    const rate = RATES[str(d.occPercent)]
    const key = `${kind}:${id}`
    if (!drops.has(key)) drops.set(key, { id, kind, ...(rate && kind !== 'first' ? { rate } : {}) })
  }
  return [...drops.values()]
}

/** What the condition of the other version is, without its label. */
const condition = (stage: Json | undefined): string | undefined =>
  plain(stage?.description).replace(/^.*Condition ?: ?\n?/s, '') || undefined

function readStage(s: Json, table: Json): Stage | null {
  const [id, code, path] = [str(s.stageId), str(s.code), str(s.levelId)]
  if (!id || !code || !path || s.isStoryOnly === true || id.includes('#')) return null
  const challenge = condition(record(table)[str(s.hardStagedId)] as Json | undefined)
  const extreme = condition(record(table)[str(s.sixStarStageId)] as Json | undefined)
  const mode = Object.hasOwn(MODES, str(s.diffGroup)) ? MODES[str(s.diffGroup)] : undefined
  const level = str(s.dangerLevel)
  return {
    id,
    code,
    name: str(s.name),
    ...(mode ? { mode } : {}),
    sanity: num(s.apCost),
    ...(level && level !== '-' ? { level } : {}),
    ...(s.bossMark === true ? { boss: true } : {}),
    exp: num(s.expGain),
    lmd: num(s.goldGain),
    description: plain(s.description),
    ...(challenge ? { challenge } : {}),
    ...(extreme ? { extreme } : {}),
    path: path.toLowerCase(),
    drops: readDrops(s)
  }
}

const EVENT_LABELS: [RegExp, string][] = [
  [/MINISTORY/, 'Vignette'],
  [/BRANCHLINE/, 'Intermezzo'],
  [/SIDESTORY|SIDE$|^DEFAULT$/, 'Side Story'],
  [/MAINSS/, 'Main story']
]
const PERMANENT_LABELS: Record<string, string> = {
  SIDESTORY: 'Side Story',
  BRANCHLINE: 'Intermezzo',
  MAINLINE: 'Main story'
}
const time = (seconds: unknown): string => new Date(num(seconds) * 1000).toISOString()

/** Stages with their zones -> campaign and events. */
export function readGroups(
  tables: Record<'stages' | 'zones' | 'activities' | 'permanent', unknown>
): StageGroup[] {
  const table = record(record(tables.stages).stages)
  const zones = record(record(tables.zones).zones)
  const weekly = record(record(tables.zones).weeklyAdditionInfo)
  const activities = record(record(tables.activities).basicInfo)
  const ofActivity = record(record(tables.activities).zoneToActivity)
  const permanent = record(record(tables.permanent).retroActList)
  const ofPermanent = record(record(tables.permanent).zoneToRetro)

  const byZone = new Map<string, Stage[]>()
  const add = (zone: string, stage: Stage | null): void => {
    if (stage && zone) byZone.set(zone, [...(byZone.get(zone) ?? []), stage])
  }
  const stagesOf = new Map<string, Stage[]>()
  for (const s of Object.values(table)) {
    if (!isRecord(s)) continue
    const stage = readStage(s, table)
    const zone = str(s.zoneId)
    // the first small events were put among the episodes: "act6d5_01"
    const first = /^(act\w+?)_/.exec(str(s.stageId))?.[1]
    const of =
      str(ofActivity[zone]) ||
      (s.stageType === 'ACTIVITY' && first && isRecord(activities[first]) ? first : '')
    if (stage && of) stagesOf.set(of, [...(stagesOf.get(of) ?? []), stage])
    if (!of || s.stageType !== 'ACTIVITY') add(zone, stage)
  }
  /** the stages of the permanent copy of an event, which have a zone of their own */
  const copies = new Map<string, Stage[]>()
  for (const s of Object.values(record(record(tables.permanent).stageList))) {
    if (!isRecord(s)) continue
    const of = str(ofPermanent[str(s.zoneId)])
    const stage = readStage(s, { ...table, ...record(record(tables.permanent).stageList) })
    if (of && stage) copies.set(of, [...(copies.get(of) ?? []), stage])
  }

  const groups: StageGroup[] = []
  const nameOf = (z: Json): string => str(z.zoneNameSecond) || str(z.zoneNameFirst)
  const index = (z: Json): number => num(z.zoneIndex)
  const zonesOf = (type: string): Json[] =>
    Object.values(zones)
      .filter(isRecord)
      .filter((z) => z.type === type)
  const episode = (z: Json): number => Number(/(\d+)$/.exec(str(z.zoneID))?.[1] ?? index(z))

  for (const z of zonesOf('MAINLINE').sort((a, b) => episode(a) - episode(b))) {
    const stages = byZone.get(str(z.zoneID))
    if (stages)
      groups.push({
        id: str(z.zoneID),
        name: nameOf(z),
        label: `Episode ${episode(z)}`,
        kind: 'campaign',
        stages
      })
  }

  const linked = new Map<string, Json>()
  for (const p of Object.values(permanent).filter(isRecord))
    for (const a of Array.isArray(p.linkedActId) ? p.linkedActId : []) linked.set(str(a), p)
  const events = new Map<string, StageGroup>()
  for (const p of Object.values(permanent).filter(isRecord)) {
    const stages = copies.get(str(p.retroId))
    if (!stages) continue
    const main = Object.values(zones)
      .filter(isRecord)
      .find((z) => z.type === 'MAINLINE_RETRO' && ofPermanent[str(z.zoneID)] === p.retroId)
    const number = main && /(\d+)$/.exec(str(main.zoneNameThird))?.[1]
    if (number) {
      groups.push({
        id: str(p.retroId),
        name: str(p.name) || nameOf(main),
        label: `Episode ${number}`,
        kind: 'campaign',
        stages
      })
      continue
    }
    events.set(str(p.retroId), {
      id: str(p.retroId),
      name: str(p.name),
      label: PERMANENT_LABELS[str(p.type)] ?? 'Side Story',
      kind: 'event',
      permanentFrom: time(p.startTime),
      runs: [],
      stages
    })
  }
  const campaign = new Set(groups.flatMap((g) => g.stages.map((s) => s.id)))
  for (const a of Object.values(activities).filter(isRecord)) {
    const id = str(a.id)
    const run = { start: time(a.startTime), end: time(a.endTime) }
    const known = events.get(str(linked.get(id)?.retroId))
    if (known) {
      known.runs?.push(run)
      continue
    }
    const stages = stagesOf.get(id)?.filter((s) => !campaign.has(s.id))
    if (!stages?.length) continue
    const type = str(a.displayType) === 'NONE' ? str(a.type) : str(a.displayType)
    const name = str(a.name).replace(/ ?[-–] ?Rerun$/i, '')
    events.set(id, {
      id,
      name,
      label: EVENT_LABELS.find(([kind]) => kind.test(type))?.[1] ?? 'Special mode',
      kind: 'event',
      runs: [run],
      stages
    })
  }
  const lastRun = (g: StageGroup): string => g.runs?.at(-1)?.start ?? g.permanentFrom ?? ''
  for (const g of events.values()) g.runs?.sort((a, b) => a.start.localeCompare(b.start))
  // the latest first
  groups.push(...[...events.values()].sort((a, b) => lastRun(b).localeCompare(lastRun(a))))

  const annihilation = zonesOf('CAMPAIGN').flatMap((z) => byZone.get(str(z.zoneID)) ?? [])
  if (annihilation.length > 0)
    groups.push({
      id: 'annihilation',
      name: 'Annihilation',
      label: 'Weekly Orundum',
      kind: 'annihilation',
      stages: annihilation.sort((a, b) => a.id.localeCompare(b.id))
    })
  for (const z of zonesOf('WEEKLY').sort((a, b) => index(a) - index(b))) {
    const stages = byZone.get(str(z.zoneID))
    const days = record(weekly[str(z.zoneID)]).daysOfWeek
    if (stages)
      groups.push({
        id: str(z.zoneID),
        name: nameOf(z),
        label: 'Supplies',
        kind: 'supplies',
        ...(Array.isArray(days) && days.length < 7 ? { days: days.map(num) } : {}),
        stages
      })
  }
  return groups
}

const KINDS: Record<string, Enemy['kind']> = { NORMAL: 'normal', ELITE: 'elite', BOSS: 'boss' }

/** A field of the enemy file: undefined where it is the one of the level before. */
const defined = (v: unknown): unknown =>
  isRecord(v) && v.m_defined === true ? v.m_value : undefined

/** Statistics written in an entry of the enemy file, or in a stage that changes them. */
export function readStats(data: unknown): Partial<EnemyStats> {
  const a = record(record(data).attributes)
  const [hp, atk, def, res] = [a.maxHp, a.atk, a.def, a.magicResistance].map(defined)
  return {
    ...(typeof hp === 'number' ? { hp } : {}),
    ...(typeof atk === 'number' ? { atk } : {}),
    ...(typeof def === 'number' ? { def } : {}),
    ...(typeof res === 'number' ? { res } : {})
  }
}

export function readEnemies(handbook: unknown, database: unknown): Record<string, Enemy> {
  const known = record(record(handbook).enemyData)
  const enemies: Record<string, Enemy> = {}
  for (const [id, raw] of Object.entries(record(record(database).enemies ?? database))) {
    const levels: EnemyStats[] = []
    let first: Json = {}
    for (const entry of list(raw)) {
      const data = record(entry.enemyData)
      if (levels.length === 0) first = data
      const base = levels[0] ?? { hp: 0, atk: 0, def: 0, res: 0 }
      levels[num(entry.level)] = { ...base, ...readStats(data) }
    }
    const info = record(known[id])
    const name = str(info.name) || str(defined(first.name))
    if (!name || levels.length === 0) continue
    const types = Array.isArray(info.damageType) ? info.damageType : []
    const notes = [plain(info.ability), ...list(info.abilityList).map((a) => plain(a.text))].filter(
      Boolean
    )
    enemies[id] = {
      name,
      kind: KINDS[str(info.enemyLevel) || str(defined(first.levelType))] ?? 'normal',
      ...(defined(first.motion) === 'FLY' ? { flying: true } : {}),
      ...(types.includes('MAGIC') ? { arts: true } : {}),
      notes: [...new Set(notes)],
      levels: Array.from(levels, (l) => l ?? levels[0])
    }
  }
  return enemies
}

/** Chinese name -> operator or summoned unit, in the words of the global game when it has it already. */
export function readUnits(global: unknown, chinese: unknown): StageIndex['units'] {
  const units: StageIndex['units'] = {}
  const english = record(global)
  for (const [id, raw] of Object.entries(record(chinese))) {
    if (!isRecord(raw) || !/^(?:char|token|trap)_/.test(id)) continue
    const written = str(raw.name)
    const name = str(record(english[id]).name) || str(raw.appellation)
    if (!written || !name) continue
    // two units may share a name: an operator goes before what it summons
    if (
      !Object.hasOwn(units, written) ||
      (id.startsWith('char_') && !units[written].id.startsWith('char_'))
    )
      units[written] = { id, name }
  }
  return units
}

export function readItems(table: unknown, used: Set<string>): StageIndex['items'] {
  const items: StageIndex['items'] = {}
  for (const [id, raw] of Object.entries(record(record(table).items))) {
    if (!isRecord(raw) || !str(raw.name)) continue
    if (!used.has(id) && str(raw.itemType) !== 'MATERIAL') continue
    items[id] = { name: str(raw.name), icon: `${IMAGES}/item/${str(raw.iconId)}.png` }
  }
  return items
}

/** Throws, so that the saved copy is kept, when much less than usual can be read. */
export function requireStages(index: StageIndex): StageIndex {
  const count = (kind: StageGroup['kind']): number =>
    index.groups.filter((g) => g.kind === kind).length
  const found = {
    campaign: count('campaign'),
    events: count('event'),
    stages: index.groups.reduce((n, g) => n + g.stages.length, 0),
    enemies: Object.keys(index.enemies).length,
    units: Object.keys(index.units).length
  }
  for (const [what, min] of Object.entries(MIN))
    if (found[what as keyof typeof MIN] < min)
      throw new Error(
        `Arknights stages: ${found[what as keyof typeof MIN]} ${what}, expected at least ${min} (format changed?)`
      )
  return index
}

/** The whole index. `read` gives a file already decoded: one at a time, they are large. */
export function parseStages(read: (file: StageFile) => unknown): StageIndex {
  const groups = readGroups({
    stages: read('stages'),
    zones: read('zones'),
    activities: read('activities'),
    permanent: read('permanent')
  })
  const used = new Set(groups.flatMap((g) => g.stages.flatMap((s) => s.drops.map((d) => d.id))))
  return requireStages({
    groups,
    items: readItems(read('items'), used),
    enemies: readEnemies(read('handbook'), read('enemies')),
    units: readUnits(read('units'), read('chineseUnits'))
  })
}
