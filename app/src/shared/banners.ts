import { nameKey } from './names'

export interface BannerSkill {
  name: string
  /** "Ultimate · AoE", in the words of the source */
  kind?: string
  text: string
}

export interface BannerPerson {
  name: string
  picture?: string
  /** only of the new ones: the others have a page of their own in the app */
  skills?: BannerSkill[]
}

/** Days are ISO dates without a time: servers of different regions change at different hours. */
export interface Banner {
  people: BannerPerson[]
  title?: string
  /** missing: to be announced */
  start?: string
  /** last day; missing: not announced */
  end?: string
  rerun?: boolean
  /** others with a better chance on the same banner */
  also?: string[]
  /** pictures of the announcement, when it names nobody in writing */
  pictures?: string[]
  /** the announcement */
  link?: string
}

/** A character somebody has written about, without a banner yet. */
export interface Announced {
  name: string
  /** day of the announcement of the makers of the game; missing in what others write */
  on?: string
  /** day somebody expects it */
  expected?: string
  /** "5.0, phase 2" */
  version?: string
  /** "5-star · Physical · Harmony" */
  facts?: string
  link: string
  picture?: string
  /** what the announcement says */
  words?: string
}

export interface BannerReport {
  source: string
  /** written by the makers of the game */
  official?: boolean
  sourceUpdated?: string
  banners: Banner[]
  /** names on the banners that have ended */
  past: string[]
  announced: Announced[]
}

/** What all the sources say about a character to come. */
export interface Coming extends Announced {
  /** shown by the makers of the game */
  official: boolean
  /** who says when it comes and what it is like, when it is not them */
  by?: string
}
export interface ShownPerson extends BannerPerson {
  announced?: Coming
}
export interface ShownBanner extends Omit<Banner, 'people'> {
  people: ShownPerson[]
  source: string
  official: boolean
}

export interface BannerPlan {
  next: ShownBanner[]
  now: ShownBanner[]
  /** without a date of the makers of the game */
  announced: Coming[]
}

/** The words of a name in any order: "Trailblazer: Finality" is "Finality Trailblazer". */
const personKey = (name: string): string =>
  name
    .split(/[\s:•-]+/)
    .map(nameKey)
    .sort()
    .join('')

/** The day of a moment, as the reports write days. */
export const dayOf = (iso: string): string => iso.slice(0, 10)

/** After this many days an announcement tells nothing about what is to come. */
const OLD_ANNOUNCEMENT = 150
/** A character is shown at most this long before its banner: one the app knows is out by then. */
const OUT_BY = 60

export const daysBetween = (from: string, to: string): number =>
  Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000)

/**
 * Puts together what the sources say about a game. What runs and what comes is told by the dates and not by the source:
 * its copy may be some days old. `isKnown`: the app has that character.
 */
export function planBanners(
  reports: BannerReport[],
  today: string,
  isKnown: (name: string) => boolean = () => false
): BannerPlan {
  const announced = new Map<string, Coming>()
  for (const r of reports)
    for (const a of r.announced) {
      const key = personKey(a.name)
      const [known, official] = [announced.get(key), r.official === true]
      const both = official ? { ...known, ...a } : { ...a, ...known }
      const expected = a.expected ?? known?.expected
      announced.set(key, {
        ...both,
        official: official || known?.official === true,
        ...(official ? {} : { by: r.source }),
        expected
      })
    }
  const all = reports.flatMap((r) =>
    r.banners.map((b): ShownBanner => ({
      ...b,
      source: r.source,
      official: r.official === true,
      people: b.people.map((p) => {
        const own = announced.get(personKey(p.name))
        return own ? { ...p, announced: own } : p
      })
    }))
  )
  const early = (b: ShownBanner): string => b.start ?? '~'
  const next = all
    .filter((b) => !b.start || b.start > today)
    .sort((a, b) => (early(a) < early(b) ? -1 : early(a) > early(b) ? 1 : 0))
  const now = all
    .filter((b) => b.start && b.start <= today && (!b.end || b.end >= today))
    .sort((a, b) =>
      (a.end ?? '~') < (b.end ?? '~') ? -1 : (a.end ?? '~') > (b.end ?? '~') ? 1 : 0
    )
  const seen = new Set(
    [...all.flatMap((b) => b.people.map((p) => p.name)), ...reports.flatMap((r) => r.past)].map(
      personKey
    )
  )
  return {
    next,
    now,
    announced: [...announced]
      .filter(([key, a]) => {
        const age = a.on ? daysBetween(a.on, today) : 0
        // only others write about them: out by now, or a page left behind
        if (!a.official && (a.expected ? a.expected <= today : isKnown(a.name))) return false
        return !seen.has(key) && age <= OLD_ANNOUNCEMENT && !(age > OUT_BY && isKnown(a.name))
      })
      .map(([, a]) => (a.expected && a.expected <= today ? { ...a, expected: undefined } : a))
      .sort(
        (a, b) =>
          (a.expected ?? '9999').localeCompare(b.expected ?? '9999') ||
          Number(b.official) - Number(a.official)
      )
  }
}
