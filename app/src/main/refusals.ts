import { join } from 'node:path'
import { z } from 'zod'
import { isDiskStuck } from '../shared/disk'
import { readCacheFile, writeCacheFile } from './files'

/**
 * After refusing the lists of a source for this long, and on this many days, they are taken as they are, or it would
 * be blocked for ever. The days are there because time with the app closed says nothing about the source.
 */
const PATIENCE = 7 * 24 * 60 * 60_000
const MIN_DAYS = 3

const RefusalsSchema = z.object({
  /** First refusal since the last good list. */
  refusedSince: z.iso.datetime().optional(),
  /** Days since then with a refusal, as local dates ("2026-12-23"). */
  refusedOn: z.array(z.iso.date()).default([]),
  /** Notes that were taken for lost characters and then accepted: they are never refused again. */
  acceptedNotes: z.array(z.string())
})
type Refusals = z.infer<typeof RefusalsSchema>

export const NO_REFUSALS: Refusals = { refusedOn: [], acceptedNotes: [] }

/** Local date as "2026-12-23", the format of Sweden. */
const dayOf = (date: Date): string => date.toLocaleDateString('sv-SE')

/** Beside the saved copy of the source, so "Clear cache" removes both. */
const fileFor = (dir: string, id: string): string => join(dir, `${id}.refusals.json`)

/**
 * A missing or damaged record means no refusal yet; null, that the disk does not answer: there may be one, not to be
 * written over. A date in the future, from a wrong clock, becomes `now`.
 */
export async function readRefusals(dir: string, id: string, now: Date): Promise<Refusals | null> {
  try {
    const saved = RefusalsSchema.parse(JSON.parse(await readCacheFile(fileFor(dir, id))))
    if (saved.refusedSince && Date.parse(saved.refusedSince) > now.getTime())
      saved.refusedSince = now.toISOString()
    return { ...saved, refusedOn: saved.refusedOn.filter((day) => day <= dayOf(now)) }
  } catch (e) {
    return isDiskStuck(e) ? null : NO_REFUSALS
  }
}

export async function writeRefusals(dir: string, id: string, refusals: Refusals): Promise<void> {
  await writeCacheFile(fileFor(dir, id), JSON.stringify(refusals))
}

/** The record with a refusal of today. */
export const withRefusal = (refusals: Refusals, now: Date): Refusals => ({
  ...refusals,
  refusedSince: refusals.refusedSince ?? now.toISOString(),
  refusedOn: [...new Set([...refusals.refusedOn, dayOf(now)])]
})

/** Whether one more refusal today would be one too many. */
export function isPatienceOver(refusals: Refusals, now: Date): boolean {
  const { refusedSince, refusedOn } = withRefusal(refusals, now)
  return now.getTime() - Date.parse(refusedSince!) >= PATIENCE && refusedOn.length >= MIN_DAYS
}
