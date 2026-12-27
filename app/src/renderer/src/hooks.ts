import { useEffect, useMemo, useState } from 'react'
import type {
  Build,
  Character,
  Code,
  GameId,
  Showcase,
  SourceState,
  TierList
} from '../../shared/types'
import { isAddedId } from '../../shared/added-id'
import { mergeCodes, type DatedReport } from '../../shared/codes'
import { benchSource, type AnyBench } from '../../shared/bench'
import { costsSource, type Costs } from '../../shared/costs'
import { GAME_DATA } from '../../shared/game-data'
import type { FarmingGuide, MaterialGuide, StageIndex } from '../../shared/guides'
import { BUILD_SOURCES, KNOWN_SOURCES } from '../../shared/sources'
import { nameSearch } from '../../shared/names'
import { skillsOf, type SkillBook, type SkillEntry } from '../../shared/skills'
import { resolveTier } from '../../shared/tiers'
import { applySource, useStore } from './store'

export interface GameData {
  characters: Character[]
  /** in the order of KNOWN_SOURCES; only sources with data */
  tiers: TierList[]
  /** tier lists paired with the state of their source */
  tierSources: { state: SourceState; tier: TierList }[]
  codes: Code[]
  owned: Set<string>
  sources: SourceState[]
}

const EMPTY: string[] = []
const TEN_MINUTES = 10 * 60 * 1000

/** The time, renewed every ten minutes: a code may end while the app is open. */
function useNow(): string {
  const [now, setNow] = useState(() => new Date().toISOString())
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date().toISOString()), TEN_MINUTES)
    return () => clearInterval(timer)
  }, [])
  return now
}

export function useGameData(game: GameId): GameData {
  const { sources, data, settings } = useStore()
  const now = useNow()
  const disabled = settings?.disabledProviders ?? EMPTY
  const manual = settings?.owned[game] ?? EMPTY
  const showcase = disabled.includes(`${game}.account`)
    ? undefined
    : (data[`${game}.account`] as Showcase | undefined)

  return useMemo(() => {
    const prefix = `${game}.`
    const live = (s: SourceState): boolean =>
      s.providerId.startsWith(prefix) && !disabled.includes(s.providerId)
    const states = Object.values(sources).filter(live)
    const chars = states.find((s) => s.kind === 'characters')
    const characters = (chars ? (data[chars.providerId] as Character[] | null) : null) ?? []

    const known = (KNOWN_SOURCES[game] ?? []).map((k) => k.id)
    const order = (s: SourceState): number =>
      known.includes(s.providerId) ? known.indexOf(s.providerId) : known.length
    const tierSources = states
      .filter((s) => s.kind === 'tier' && data[s.providerId])
      .map((s) => ({
        state: s,
        tier: resolveTier(data[s.providerId] as TierList, characters, game)
      }))
      .sort((a, b) => order(a.state) - order(b.state))

    const reports = states
      .filter((s) => s.kind === 'codes' && data[s.providerId])
      .map((s): DatedReport => ({ ...(data[s.providerId] as DatedReport), fetchedAt: s.fetchedAt }))

    return {
      characters,
      tiers: tierSources.map((t) => t.tier),
      tierSources,
      codes: mergeCodes(reports, now),
      owned: new Set([...manual, ...(showcase?.characters.map((c) => c.id) ?? [])]),
      sources: states
    }
  }, [sources, data, game, disabled, manual, showcase, now])
}

export interface GuideData {
  farming: FarmingGuide | null
  materials: MaterialGuide | null
  stages: StageIndex | null
}

/** The guides of a game, from the sources that are switched on. */
export function useGuides(game: GameId): GuideData {
  const { data, settings } = useStore()
  const of = <T>(kind: SourceState['kind']): T | null => {
    const id = KNOWN_SOURCES[game]?.find((s) => s.kind === kind)?.id
    if (!id || settings?.disabledProviders.includes(id)) return null
    return (data[id] as T | null | undefined) ?? null
  }
  /** An added game may have guides on two sites: one after the other. */
  const farming = (): FarmingGuide | null => {
    if (!isAddedId(game)) return of('farming')
    const guides = (KNOWN_SOURCES[game] ?? [])
      .filter((s) => s.kind === 'farming' && !settings?.disabledProviders.includes(s.id))
      .flatMap((s) => (data[s.id] as FarmingGuide | null | undefined) ?? [])
    if (guides.length < 2) return guides[0] ?? null
    return {
      source: guides[0].source,
      pages: guides.flatMap((g) => g.pages.map((p) => ({ ...p, source: g.source })))
    }
  }
  return { farming: farming(), materials: of('materials'), stages: of('stages') }
}

/** Of an added game every source is tried: one that does not have it is not late. */
const missing = (s: SourceState): boolean =>
  s.errorCode === 'not-found' && isAddedId(s.providerId.split('.')[0])

/** When something was last downloaded, and how many sources could not be, over all the games. */
export function useLastUpdate(): { at: string | undefined; behind: number } {
  const { sources, settings } = useStore()
  const live = Object.values(sources).filter(
    (s) => !settings?.disabledProviders.includes(s.providerId)
  )
  const at = live
    .flatMap((s) => s.fetchedAt ?? [])
    .sort()
    .at(-1)
  return { at, behind: live.filter((s) => s.state !== 'fresh' && s.error && !missing(s)).length }
}

/** Characters with the text in their name or in one of their other names. A blank text finds them all. */
export function useSearch(characters: Character[], text: string): Character[] {
  return useMemo(() => {
    const matches = nameSearch(text)
    return matches ? characters.filter((c) => matches([c.name, ...(c.aliases ?? [])])) : characters
  }, [characters, text])
}

export function useShowcase(game: GameId): {
  showcase: Showcase | null
  state: SourceState | null
} {
  const { sources, data, settings } = useStore()
  const id = `${game}.account`
  if (settings?.disabledProviders.includes(id)) return { showcase: null, state: null }
  return { showcase: (data[id] as Showcase | undefined) ?? null, state: sources[id] ?? null }
}

/** The build of the open character. Asked for again after a refresh: the page may stay open for days. */
export function useBuild(
  game: GameId,
  id: string | null
): { build: Build | null; state: SourceState | null } {
  const [res, setRes] = useState<{
    key: string
    build: Build | null
    state: SourceState | null
  } | null>(null)
  const key = id && `${game}:${id}`
  const { sources } = useStore()
  const refreshed = [`${game}.characters`, BUILD_SOURCES[game].index]
    .map((source) => sources[source]?.fetchedAt)
    .join()
  useEffect(() => {
    if (!id || !key) return
    let alive = true
    // the copy at once, unless the answer of the source is there first
    void window.hub.getSavedBuild(game, id).then(
      (r) => {
        if (alive && r)
          setRes((cur) => (cur?.key === key ? cur : { key, build: r.data, state: r.state }))
      },
      () => undefined // getBuild says what is wrong
    )
    void window.hub.getBuild(game, id).then(
      (r) => {
        if (alive) setRes({ key, build: r.data, state: r.state })
      },
      (e) => {
        console.error('build not read', e)
        const state: SourceState = {
          providerId: `${game}.build.${id}`,
          kind: 'build',
          label: BUILD_SOURCES[game].label,
          state: 'error',
          error: 'The build could not be read. Try again shortly.'
        }
        // what is on screen stays
        if (alive)
          setRes((cur) => (cur?.key === key && cur.build ? cur : { key, build: null, state }))
      }
    )
    return () => {
      alive = false
    }
  }, [game, id, key, refreshed])
  return res && res.key === key
    ? { build: res.build, state: res.state }
    : { build: null, state: null }
}

/** What it takes to max the open character. Asked for again after a refresh, like the build. */
export function useCosts(
  game: GameId,
  id: string | null
): { costs: Costs | null; state: SourceState | null } {
  const [res, setRes] = useState<{
    key: string
    costs: Costs | null
    state: SourceState | null
  } | null>(null)
  const key = id && `${game}:${id}`
  const { sources, settings } = useStore()
  const source = costsSource(game)
  const off = settings?.disabledProviders.includes(source.id)
  const refreshed = sources[`${game}.characters`]?.fetchedAt
  useEffect(() => {
    if (!id || !key) return
    let alive = true
    void window.hub.getCosts(game, id).then(
      (r) => {
        if (alive) setRes({ key, costs: r.data, state: r.state })
      },
      (e) => {
        console.error('costs not read', e)
        const state: SourceState = {
          ...costsSource(game),
          providerId: `${game}.costs.${id}`,
          state: 'error'
        }
        // what is on screen stays
        if (alive)
          setRes((cur) => (cur?.key === key && cur.costs ? cur : { key, costs: null, state }))
      }
    )
    return () => {
      alive = false
    }
  }, [game, id, key, refreshed, off])
  return res && res.key === key
    ? { costs: res.costs, state: res.state }
    : { costs: null, state: null }
}

/** What the open character can be tested with, once its build test is opened. */
export function useBench(
  game: GameId,
  id: string
): { bench: AnyBench | null; state: SourceState | null } {
  const [res, setRes] = useState<{ bench: AnyBench | null; state: SourceState | null }>({
    bench: null,
    state: null
  })
  const refreshed = useStore().sources[`${game}.characters`]?.fetchedAt
  useEffect(() => {
    let alive = true
    void window.hub.getBench(game, id).then(
      (r) => {
        if (alive) setRes({ bench: r.data, state: r.state })
      },
      (e) => {
        console.error('build test not read', e)
        const state: SourceState = {
          ...benchSource(game),
          providerId: `${game}.bench.${id}`,
          state: 'error'
        }
        // what is on screen stays
        if (alive) setRes((cur) => (cur.bench ? cur : { bench: null, state }))
      }
    )
    return () => {
      alive = false
    }
  }, [game, id, refreshed])
  return res
}

export function useImageProgress(): { done: number; total: number } | null {
  const [p, setP] = useState<{ done: number; total: number } | null>(null)
  useEffect(() => {
    let alive = true
    void window.hub.getImageProgress().then(
      (v) => {
        if (alive) setP((cur) => cur ?? v)
      },
      () => undefined // the next image sends it
    )
    const off = window.hub.onImages(setP)
    return () => {
      alive = false
      off()
    }
  }, [])
  return p
}

/** What is known of the skills of the open character, unless its source is switched off. */
export function useSkills(
  character: Character | undefined,
  characters: Character[]
): SkillEntry | null {
  const { data, settings } = useStore()
  const id = KNOWN_SOURCES[character?.game ?? 'hsr']?.find((s) => s.kind === 'skills')?.id
  const book =
    id && !settings?.disabledProviders.includes(id)
      ? (data[id] as SkillBook | undefined)
      : undefined
  return useMemo(
    () => (character && book ? skillsOf(character, characters, book) : null),
    [character, characters, book]
  )
}

const linked = new Set<string>()

/** Re-reads the saved showcase on startup (main falls back to cache if Mihomo is down). Once per game+uid, StrictMode-safe. */
export function useAutoLink(game: GameId): void {
  const { settings, data } = useStore()
  const uid = settings?.uid[game]
  const has = Boolean(data[`${game}.account`])
  const off =
    !GAME_DATA[game].account || (settings?.disabledProviders.includes(`${game}.account`) ?? false)
  useEffect(() => {
    if (!uid || has || off) return
    const key = `${game}:${uid}`
    if (linked.has(key)) return
    linked.add(key)
    void window.hub
      .linkAccount(game, uid)
      .then((r) => applySource(r.state, r.data))
      .catch(() => undefined)
  }, [uid, has, off, game])
}
