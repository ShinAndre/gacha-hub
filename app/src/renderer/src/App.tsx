import { useEffect, useState } from 'react'
import { GAMES } from '../../shared/games'
import type { GameId } from '../../shared/types'
import { useAutoLink, useBuild, useGameData, useImageProgress, useShowcase } from './hooks'
import { initStore, updateSettings, useStore } from './store'
import { Sidebar } from './components/Sidebar'
import { SettingsView } from './components/SettingsView'
import { SourceBadge } from './components/SourceBadge'
import { CodesView } from './components/CodesView'
import { AccountView } from './components/AccountView'
import { Tabs } from './components/Tabs'
import { MusicPlayer, PlayerSlot, PlayerVideo } from './components/MusicPlayer'
import { THEMES } from './themes'

type Tab = 'characters' | 'tier' | 'codes' | 'account'
const TABS: { id: Tab; label: string }[] = [
  { id: 'characters', label: 'Characters' },
  { id: 'tier', label: 'Tier list' },
  { id: 'codes', label: 'Codes' },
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

  if (!settings || !game) return <p>Loading…</p>

  const select = (g: GameId): void => {
    setGame(g)
    setView('game')
    setOpenId(null)
    void updateSettings({ lastGame: g })
  }
  return (
    <MusicPlayer
      game={game}
      settings={settings.music}
      theme={settings.theme}
      onSave={(music) => void updateSettings({ music }).catch((e) => console.error('music settings not saved', e))}
    >
      <div className="shell">
        <div className="shell-side">
          <Sidebar current={game} onSelect={select} onSettings={() => setView('settings')} progress={progress} />
          <PlayerVideo />
          <PlayerSlot slot="sidebar" />
        </div>
        <div className="shell-main">
          <PlayerSlot slot="top" />
          <main>
            <GameArea game={game} tab={tab} setTab={setTab} view={view} openId={openId} setOpenId={setOpenId} />
          </main>
          <PlayerSlot slot="bottom" />
        </div>
      </div>
    </MusicPlayer>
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
  const { settings, data: store } = useStore()
  const info = GAMES.find((g) => g.id === game)!
  const data = useGameData(game)
  const { showcase, state: accountState } = useShowcase(game)
  const { build, state: buildState } = useBuild(game, openId)
  useAutoLink(game)
  if (!settings) return <></>
  const views = THEMES[settings.theme].views

  if (view === 'settings')
    return <SettingsView game={game} settings={settings} sources={data.sources} onUpdate={(p) => updateSettings(p)} />
  if (!info.implemented) return <p className="coming-soon">Coming soon</p>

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
            <button type="button" className="shell-button" onClick={() => setOpenId(null)}>
              Back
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
              onOpen={setOpenId}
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
          <button
            type="button"
            className="shell-button"
            onClick={() => void window.hub.openExternal(PRYDWEN_TIER)}
          >
            Open on Prydwen
          </button>
          {data.tiers.length === 0 && <p>No tier list available.</p>}
          <views.TierListView
            tiers={data.tiers}
            sources={data.tierSources.map((t) => t.state)}
            characters={data.characters}
            owned={data.owned}
            onOpen={(id) => { setTab('characters'); setOpenId(id) }}
          />
        </>
      )}
      {tab === 'codes' && <CodesView codes={data.codes} sources={kindStates('codes').map((s) => {
        const r = store[s.providerId] as { sourceUpdated?: string; retired?: boolean } | null | undefined
        return { ...s, sourceUpdated: r?.sourceUpdated, retired: r?.retired }
      })} />}
      {tab === 'account' && <AccountView game={game} showcase={showcase} state={accountState} />}
    </>
  )
}

export default App
