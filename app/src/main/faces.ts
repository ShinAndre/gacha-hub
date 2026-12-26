import { readFile } from 'node:fs/promises'
import { gunzipSync } from 'node:zlib'
import { z } from 'zod'
import { CELLS, printOf, SEEN, type Face, type Rgba } from '../shared/read-cards'
import { writeFileAtomic } from './files'

/** The portraits of the operators of Arknights in every outfit, made small, to recognise them on the screen. */

const REPO = 'yuanyan3060/ArknightsGameResource'
export const LIST_URL = `https://api.github.com/repos/${REPO}/git/trees/main:avatar`
const pictureUrl = (file: string): string =>
  `https://raw.githubusercontent.com/${REPO}/main/avatar/${encodeURIComponent(file)}`

const FacesSchema = z.object({
  /** ISO time of the last look at the list */
  checked: z.string(),
  /** by file: the version of the picture, its colours and where it is solid, in base64 */
  faces: z.record(z.string(), z.tuple([z.string(), z.string(), z.string()]))
})
export type SavedFaces = z.infer<typeof FacesSchema>
const ListSchema = z.object({
  truncated: z.boolean().optional(),
  tree: z.array(z.object({ path: z.string(), sha: z.string() }))
})

const DAY = 24 * 3_600_000
/** Pictures that fail in a row before the rest waits for the next day. */
const FAILURES = 5

/** The operator of a picture. Amiya has a unit of her own for each of her classes, and they are all her. */
export function ownerOf(file: string): string | null {
  const id = /^(char_\d+_[a-z0-9]+)(?:[_.])/.exec(file)?.[1] ?? null
  return id && /^char_\d+_amiya\d?$/.test(id) ? 'char_002_amiya' : id
}

/** `picture`: a whole portrait. */
export function pack(picture: Rgba): [string, string] {
  const { rgb, solid } = printOf(picture, {
    x: picture.w * SEEN.x,
    y: picture.h * SEEN.y,
    w: picture.w * SEEN.w,
    h: picture.h * SEEN.h
  })
  return [Buffer.from(rgb).toString('base64'), Buffer.from(solid).toString('base64')]
}

export function unpack(saved: SavedFaces): Face[] {
  return Object.entries(saved.faces).flatMap(([file, [, rgb, solid]]) => {
    const id = ownerOf(file)
    const print = {
      rgb: new Uint8Array(Buffer.from(rgb, 'base64')),
      solid: new Uint8Array(Buffer.from(solid, 'base64'))
    }
    return id && print.rgb.length === 3 * CELLS && print.solid.length === CELLS
      ? [{ id, print }]
      : []
  })
}

export interface FacesDeps {
  /** the ones that come with the app, compressed */
  shipped: string
  /** where the newer ones are kept */
  file: string
  getText: (url: string) => Promise<string>
  getPicture: (url: string) => Promise<Buffer>
  /** null when it is no picture */
  decode: (bytes: Buffer) => Rgba | null
  /** ids of the operators of the app */
  known: () => Promise<Set<string>>
  now?: () => Date
}

export function createFaces(deps: FacesDeps): {
  get: () => Promise<Face[]>
  /** Adds the outfits that came out since. True when there are new ones. */
  refresh: () => Promise<boolean>
} {
  const now = deps.now ?? (() => new Date())
  let saved: SavedFaces | null = null
  let running: Promise<boolean> | null = null

  const load = async (): Promise<SavedFaces> => {
    if (saved) return saved
    const shipped = FacesSchema.parse(
      JSON.parse(gunzipSync(await readFile(deps.shipped)).toString('utf8'))
    )
    const own = await readFile(deps.file, 'utf8')
      .then((t) => FacesSchema.parse(JSON.parse(t)))
      .catch(() => null)
    saved = own
      ? { checked: own.checked, faces: { ...shipped.faces, ...own.faces } }
      : { ...shipped, checked: '' }
    return saved
  }

  const update = async (): Promise<boolean> => {
    const { checked, faces } = await load()
    const age = now().getTime() - Date.parse(checked)
    if (age >= 0 && age < DAY) return false
    const list = ListSchema.parse(JSON.parse(await deps.getText(LIST_URL)))
    const known = await deps.known()
    const wanted = list.tree.filter(({ path, sha }) => {
      const id = path.endsWith('.png') ? ownerOf(path) : null
      return id !== null && known.has(id) && faces[path]?.[0] !== sha
    })
    const next = { ...faces }
    let [added, failed] = [0, 0]
    for (const { path, sha } of wanted) {
      try {
        const picture = deps.decode(await deps.getPicture(pictureUrl(path)))
        if (!picture) continue
        next[path] = [sha, ...pack(picture)]
        added++
        failed = 0
      } catch (e) {
        console.error(`portrait ${path} not read`, e)
        if (++failed === FAILURES) break
      }
    }
    // what failed is asked for again at the next start
    saved = { checked: failed === 0 ? now().toISOString() : checked, faces: next }
    await writeFileAtomic(deps.file, JSON.stringify(saved))
    return added > 0
  }

  return {
    get: async () => unpack(await load()),
    refresh: () => {
      running ??= update().finally(() => (running = null))
      return running
    }
  }
}
