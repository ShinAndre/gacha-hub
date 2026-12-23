import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { z } from 'zod'
import { writeFileAtomic } from './files'

/** After refusing the lists of a source for this long they are taken as they are, or it would be blocked for ever. */
const PATIENCE = 7 * 24 * 60 * 60_000

const RefusalsSchema = z.object({
  /** First refusal since the last good list. */
  refusedSince: z.iso.datetime().optional(),
  /** Notes that were taken for lost characters and then accepted: they are never refused again. */
  acceptedNotes: z.array(z.string())
})
type Refusals = z.infer<typeof RefusalsSchema>

/** Beside the saved copy of the source, so "Clear cache" removes both. */
const fileFor = (dir: string, id: string): string => join(dir, `${id}.refusals.json`)

/** A missing or damaged record means no refusal yet. A date in the future, from a wrong clock, becomes `now`. */
export async function readRefusals(dir: string, id: string, now: Date): Promise<Refusals> {
  try {
    const { refusedSince, acceptedNotes } = RefusalsSchema.parse(JSON.parse(await readFile(fileFor(dir, id), 'utf8')))
    const isFuture = refusedSince !== undefined && Date.parse(refusedSince) > now.getTime()
    return { refusedSince: isFuture ? now.toISOString() : refusedSince, acceptedNotes }
  } catch {
    return { acceptedNotes: [] }
  }
}

export async function writeRefusals(dir: string, id: string, refusals: Refusals): Promise<void> {
  await writeFileAtomic(fileFor(dir, id), JSON.stringify(refusals))
}

export const isPatienceOver = ({ refusedSince }: Refusals, now: Date): boolean =>
  refusedSince !== undefined && now.getTime() - Date.parse(refusedSince) >= PATIENCE
