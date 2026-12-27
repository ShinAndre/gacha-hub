import { z } from 'zod'
import type { BannerReport } from '../../../shared/banners'
import { BannerReportSchema } from '../../../shared/schemas'
import { fetchJson } from '../../http'
import type { Provider } from '../types'

const SOURCE = 'Outerpedia'
const URL = 'https://raw.githubusercontent.com/Sevih/outerpedia/HEAD/data/curated/banner.json'
const Day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
const FileSchema = z.array(z.object({ name: z.string(), start: Day, end: Day })).min(1)

/** One entry per hero and run; those with the same days are one banner. */
export function parseOpBanners(json: unknown): BannerReport {
  const runs = FileSchema.parse(json)
  return {
    source: SOURCE,
    announced: [],
    past: [...new Set(runs.map((r) => r.name))],
    banners: runs.map(({ name, start, end }) => ({
      people: [{ name }],
      start,
      end,
      ...(runs.some((r) => r.name === name && r.start < start) ? { rerun: true } : {})
    }))
  }
}

export const opBanners: Provider<BannerReport> = {
  id: 'op.banners.outerpedia',
  game: 'op',
  kind: 'banners',
  label: SOURCE,
  sourceUrl: 'https://outerpedia.com',
  schema: BannerReportSchema,
  fetch: async () => parseOpBanners(await fetchJson(URL))
}
