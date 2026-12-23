import { useEffect, useMemo, useState } from 'react'
import type { Build, Character, Code, GameId, Showcase, SourceState, TierList } from '../../shared/types'
import { mergeCodes, type CodeReport } from '../../shared/codes'
import { GAME_DATA } from '../../shared/game-data'
import { KNOWN_SOURCES } from '../../shared/sources'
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

export function useGameData(game: GameId): GameData {
  const { sources, data, settings } = useStore()
  const disabled = settings?.disabledProviders ?? EMPTY
  const manual = settings?.owned[game] ?? EMPTY
  const showcase = disabled.includes(`${game}.account`)
    ? undefined
    : (data[`${game}.account`] as Showcase | undefined)

  return useMemo(() => {
    const prefix = `${game}.`
    const live = (s: SourceState): boolean => s.providerId.startsWith(prefix) && !disabled.includes(s.providerId)
    const states = Object.values(sources).filter(live)
    const chars = states.find((s) => s.kind === 'characters')
    const characters = (chars ? (data[chars.providerId] as Character[] | null) : null) ?? []

    const known = (KNOWN_SOURCES[game] ?? []).map((k) => k.id)
    const order = (s: SourceState): number => (known.includes(s.providerId) ? known.indexOf(s.providerId) : known.length)
    const tierSources = states
      .filter((s) => s.kind === 'tier' && data[s.providerId])
      .map((s) => ({ state: s, tier: resolveTier(data[s.providerId] as TierList, characters, game) }))
      .sort((a, b) => order(a.state) - order(b.state))

    const reports = states
      .filter((s) => s.kind === 'codes' && data[s.providerId])
      .map((s) => data[s.providerId] as CodeReport)

    return {
      characters,
      tiers: tierSources.map((t) => t.tier),
      tierSources,
      codes: mergeCodes(reports, new Date().toISOString()),
      owned: new Set([...manual, ...(showcase?.characters.map((c) => c.id) ?? [])]),
      sources: states
    }
  }, [sources, data, game, disabled, manual, showcase])
}

export function useShowcase(game: GameId): { showcase: Showcase | null; state: SourceState | null } {
  const { sources, data, settings } = useStore()
  const id = `${game}.account`
  if (settings?.disabledProviders.includes(id)) return { showcase: null, state: null }
  return { showcase: (data[id] as Showcase | undefined) ?? null, state: sources[id] ?? null }
}

/** Fetches (or reads from cache) the build when the character sheet opens, for the games that have builds. */
export function useBuild(game: GameId, id: string | null): { build: Build | null; state: SourceState | null } {
  const [res, setRes] = useState<{ key: string; build: Build | null; state: SourceState | null } | null>(null)
  const key = id && GAME_DATA[game].features.builds ? `${game}:${id}` : null
  useEffect(() => {
    if (!id || !key) return
    let alive = true
    void window.hub.getBuild(game, id).then((r) => {
      if (alive) setRes({ key, build: r.data, state: r.state })
    })
    return () => {
      alive = false
    }
  }, [game, id, key])
  return res && res.key === key ? { build: res.build, state: res.state } : { build: null, state: null }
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

const linked = new Set<string>()

/** Re-reads the saved showcase on startup (main falls back to cache if Mihomo is down). Once per game+uid, StrictMode-safe. */
export function useAutoLink(game: GameId): void {
  const { settings, data } = useStore()
  const uid = settings?.uid[game]
  const has = Boolean(data[`${game}.account`])
  const off = !GAME_DATA[game].features.account || (settings?.disabledProviders.includes(`${game}.account`) ?? false)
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
