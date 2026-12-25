import type { Squad, SquadStep, SquadUnit } from '../../../shared/guides'

/** Squads of players on PRTS Copilot, the site of the MAA helper. Its texts are in Chinese: only names and numbers are used. */
const API = 'https://prts.maa.plus/copilot'
/** Enough to find one that suits the operators somebody has. The page shows the first ones. */
const KEPT = 30

/** The address of a page about one squad. */
export const squadPage = (id: number): string => `https://prts.plus/?op=${id}`
export const squadsUrl = (stageId: string): string =>
  `${API}/query?page=1&limit=50&levelKeyword=${encodeURIComponent(stageId)}&orderBy=hot&desc=true`
export const squadUrl = (id: number): string => `${API}/get/${id}`

type Json = Record<string, unknown>
const isRecord = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v)
const record = (v: unknown): Json => (isRecord(v) ? v : {})
const list = (v: unknown): Json[] => (Array.isArray(v) ? v.filter(isRecord) : [])
const num = (v: unknown): number | undefined =>
  typeof v === 'number' && Number.isFinite(v) ? v : undefined

function content(entry: Json): Json {
  try {
    return record(JSON.parse(String(entry.content)))
  } catch {
    return {}
  }
}

function readUnit(raw: Json): SquadUnit | null {
  if (typeof raw.name !== 'string' || !raw.name.trim()) return null
  const needs = record(raw.requirements)
  const [skill, elite, level] = [num(raw.skill), num(needs.elite), num(needs.level)]
  return {
    name: raw.name.trim(),
    ...(skill ? { skill } : {}),
    ...(elite !== undefined && (elite > 0 || level) ? { elite } : {}),
    ...(level ? { level } : {})
  }
}
const units = (v: unknown): SquadUnit[] => list(v).flatMap((u) => readUnit(u) ?? [])

/** Lower end of the share of likes that the votes allow: 1 like out of 1 is worth less than 95 out of 100. */
export function trust(likes: number, dislikes: number): number {
  const n = likes + dislikes
  if (n === 0) return 0
  const [z, p] = [1.96, likes / n]
  return (
    (p + (z * z) / (2 * n) - z * Math.sqrt((p * (1 - p) + (z * z) / (4 * n)) / n)) /
    (1 + (z * z) / n)
  )
}

/** Those of exactly this stage that did not disappoint most people, the most trusted first. None is an answer too. Throws when it is not the answer expected. */
export function parseSquads(raw: unknown, stageId: string): Squad[] {
  const data = record(record(raw).data)
  if (!Array.isArray(data.data))
    throw new Error('PRTS Copilot: no list of squads (format changed?)')
  const squads = list(data.data).flatMap((entry): Squad[] => {
    const id = num(entry.id)
    const c = content(entry)
    if (id === undefined || c.stage_name !== stageId || entry.available === false) return []
    const operators = units(c.opers)
    const groups = list(c.groups)
      .map((g) => ({ name: String(g.name ?? '').trim(), units: units(g.opers) }))
      .filter((g) => g.units.length > 0)
    const choices = groups.map((g) => g.units)
    if (operators.length + choices.length === 0) return []
    const [likes, dislikes] = [num(entry.like) ?? 0, num(entry.dislike) ?? 0]
    if (dislikes > likes) return []
    const difficulty = num(c.difficulty) ?? 0
    const uploaded = Date.parse(`${String(entry.upload_time).replace(/Z?$/, '')}+08:00`)
    return [
      {
        id,
        author: String(entry.uploader ?? ''),
        likes,
        dislikes,
        uploaded: Number.isNaN(uploaded) ? '' : new Date(uploaded).toISOString(),
        challenge: difficulty === 2 ? 'only' : difficulty === 3 ? 'also' : 'no',
        operators,
        choices,
        ...(groups.length > 0 ? { groupNames: groups.map((g) => g.name) } : {})
      }
    ]
  })
  return squads
    .sort((a, b) => trust(b.likes, b.dislikes) - trust(a.likes, a.dislikes) || b.likes - a.likes)
    .slice(0, KEPT)
}

const ACTIONS: Record<string, SquadStep['do']> = {
  deploy: 'deploy',
  部署: 'deploy',
  skill: 'skill',
  技能: 'skill',
  retreat: 'retreat',
  撤退: 'retreat'
}
const FACING: Record<string, string> = {
  up: 'up',
  down: 'down',
  left: 'left',
  right: 'right',
  上: 'up',
  下: 'down',
  左: 'left',
  右: 'right'
}

/** The steps of one squad, without those about the speed or the camera of the game: what they wait for goes to the next one. */
export function parseSteps(raw: unknown): SquadStep[] {
  const c = content(record(record(raw).data))
  if (!Array.isArray(c.actions)) throw new Error('PRTS Copilot: the squad has no steps')
  let waits: { kills?: number; dp?: number } = {}
  return list(c.actions).flatMap((a): SquadStep[] => {
    // the kind may be left out for a deployment
    const kind = ACTIONS[String(a.type ?? 'Deploy').toLowerCase()]
    const both = (one = 0, other = 0): number => Math.max(one, other)
    const [kills, dp] = [both(num(a.kills), waits.kills), both(num(a.costs), waits.dp)]
    if (!kind) {
      waits = { kills, dp }
      return []
    }
    const at = Array.isArray(a.location) ? a.location.map(num) : []
    const facing = FACING[String(a.direction ?? '').toLowerCase()]
    const name = typeof a.name === 'string' ? a.name.trim() : ''
    if (!name && at.length !== 2) return []
    waits = {}
    return [
      {
        do: kind,
        name,
        ...(at.length === 2 && at[0] !== undefined && at[1] !== undefined
          ? { at: [at[0], at[1]] as [number, number] }
          : {}),
        ...(facing && kind === 'deploy' ? { facing } : {}),
        ...(kills ? { kills } : {}),
        ...(dp ? { dp } : {})
      }
    ]
  })
}
