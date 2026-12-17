import { useEffect, useState } from 'react'
import { GAMES } from '../../shared/games'
import { unratedCharacters, disagreements } from '../../shared/tiers'
import type { GameId } from '../../shared/types'
import { useAutoLink, useBuild, useGameData, useImageProgress, useShowcase } from './hooks'
import { initStore, updateSettings, useStore } from './store'
import { Sidebar } from './components/Sidebar'
import { SettingsView } from './components/SettingsView'
import { SourceBadge } from './components/SourceBadge'
import { Tabs } from './components/Tabs'
import { THEMES } from './themes'

type Tab = 'characters' | 'tier' | 'codes' | 'account'
const TABS: { id: Tab; label: string }[] = [
  { id: 'characters', label: 'Personaggi' },
  { id: 'tier', label: 'Tier list' },
  { id: 'codes', label: 'Codici' },
  { id: 'account', label: 'Account' }
]
const PRYDWEN_TIER = 'https://www.prydwen.gg/star-rail/tier-list'

function App(): React.JSX.Element {
  const { settings } = useStore()
  const [game, setGame] = useState<GameId | null>(null)
  const [tab, setTab] = useState<Tab>('characters')
  const [view, setView] = useState<'game' | 'settings'>('game')
  const [openId, setOpenId] = useState<string | null>(null)
  const progress = useImageProgress()

  useEffect(() => initStore(), [])
  useEffect(() => {
    if (settings) document.documentElement.dataset.theme = settings.theme
  }, [settings])
  useEffect(() => {
    if (settings && game === null) setGame(settings.lastGame)
  }, [settings, game])

  if (!settings || !game) return <p>Caricamento…</p>

  const select = (g: GameId): void => {
    setGame(g)
    setView('game')
    setOpenId(null)
    void updateSettings({ lastGame: g })
  }
  return (
    <div className="shell">
      <Sidebar
        current={game}
        onSelect={select}
        onSettings={() => setView('settings')}
        progress={progress}
      />
      <main>
        <GameArea game={game} tab={tab} setTab={setTab} view={view} openId={openId} setOpenId={setOpenId} />
      </main>
    </div>
  )
}

function GameArea({
  game,
  tab,
  setTab,
  view,
  openId,
  setOpenId
}: {
  game: GameId
  tab: Tab
  setTab: (t: Tab) => void
  view: 'game' | 'settings'
  openId: string | null
  setOpenId: (id: string | null) => void
}): React.JSX.Element {
  const { settings } = useStore()
  const info = GAMES.find((g) => g.id === game)!
  const data = useGameData(game)
  const { showcase } = useShowcase(game)
  const { build, state: buildState } = useBuild(game, openId)
  useAutoLink(game)
  if (!settings) return <></>
  const views = THEMES[settings.theme].views

  if (view === 'settings')
    return <SettingsView game={game} settings={settings} sources={data.sources} onUpdate={(p) => void updateSettings(p)} />
  if (!info.implemented) return <p className="coming-soon">In arrivo</p>

  const toggleOwned = (id: string): void => {
    const cur = settings.owned[game] ?? []
    void updateSettings({ owned: { [game]: cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id] } })
  }
  const kindStates = (kind: string) => data.sources.filter((s) => s.kind === kind)
  const open = data.characters.find((c) => c.id === openId)

  return (
    <>
      <h1>{info.name}</h1>
      <Tabs tabs={TABS} current={tab} onSelect={(t) => { setTab(t); setOpenId(null) }} />
      {tab === 'characters' &&
        (open ? (
          <>
            <button type="button" onClick={() => setOpenId(null)}>
              Indietro
            </button>
            <views.CharacterDetail
              character={open}
              build={build}
              buildState={buildState}
              owned={data.owned.has(open.id)}
              onToggleOwned={() => toggleOwned(open.id)}
              showcase={showcase?.characters.find((c) => c.id === open.id)}
              characters={data.characters}
              ownedSet={data.owned}
            />
          </>
        ) : (
          <>
            {kindStates('characters').map((s) => (
              <SourceBadge key={s.providerId} source={s} />
            ))}
            <views.CharacterGrid characters={data.characters} owned={data.owned} onOpen={setOpenId} />
          </>
        ))}
      {tab === 'tier' && (
        <>
          <button type="button" onClick={() => void window.hub.openExternal(PRYDWEN_TIER)}>
            Apri su Prydwen
          </button>
          {data.tierSources.map(({ state, tier }) => (
            <p key={state.providerId}>
              <SourceBadge source={state} sourceUpdated={tier.sourceUpdated} />
            </p>
          ))}
          {data.tiers.length === 0 && <p>Nessuna tier list disponibile.</p>}
          <TierNotes tiers={data.tiers} characters={data.characters} />
          <views.TierListView tiers={data.tiers} characters={data.characters} owned={data.owned} onOpen={(id) => { setTab('characters'); setOpenId(id) }} />
        </>
      )}
      {tab === 'codes' && (
        <>
          {kindStates('codes').map((s) => (
            <SourceBadge key={s.providerId} source={s} />
          ))}
          {data.codes.length === 0 ? (
            <p>Nessun codice attivo</p>
          ) : (
            <ul>
              {data.codes.map((c) => (
                <li key={c.code}>
                  <button type="button" onClick={() => void window.hub.openExternal(`https://hsr.hoyoverse.com/gift?code=${encodeURIComponent(c.code)}`)}>
                    {c.code}
                  </button>{' '}
                  {c.rewards || 'non indicato dalla fonte'}
                  {c.status === 'uncertain' && ' (incerto)'}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      {tab === 'account' && <p>{showcase ? `${showcase.nickname}, livello ${showcase.level}` : 'Nessun account collegato.'}</p>}
    </>
  )
}

function TierNotes({ tiers, characters }: { tiers: import('../../shared/types').TierList[]; characters: import('../../shared/types').Character[] }): React.JSX.Element | null {
  const unrated = unratedCharacters(characters, tiers)
  const gaps = disagreements(tiers)
  if (tiers.length === 0) return null
  return (
    <>
      {gaps.size > 0 && (
        <p>
          Fonti in disaccordo: {characters.filter((c) => gaps.has(c.id)).map((c) => c.name).join(', ')}
        </p>
      )}
      {unrated.length > 0 && <p>Non ancora valutati: {unrated.map((c) => c.name).join(', ')}</p>}
    </>
  )
}

export default App
