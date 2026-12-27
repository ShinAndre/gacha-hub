import {
  useCallback,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState
} from 'react'
import { GAME_DATA } from '../../shared/game-data'
import { hasBench } from '../../shared/bench'
import { isCardGame } from '../../shared/over-game'
import { isAddedId } from '../../shared/added-id'
import { GAMES } from '../../shared/games'
import { isAnimated, themeFor } from '../../shared/game-themes'
import { LINKED_TIER_LIST } from '../../shared/sources'
import type { BannerReport } from '../../shared/banners'
import { categoriesOf } from '../../shared/roles'
import { rankedNames } from '../../shared/tiers'
import type { GameId, SourceState } from '../../shared/types'
import type { Settings } from '../../main/settings'
import {
  useAutoLink,
  useBuild,
  useCosts,
  useGameData,
  useGuides,
  useImageProgress,
  useSearch,
  useShowcase,
  useSkills
} from './hooks'
import { smoothly } from './smoothly'
import { initStore, saveOwned, saveSource, updateSettings, useStore } from './store'
import { useNarrow } from './useNarrow'
import { Sidebar } from './components/Sidebar'
import { TopBar } from './components/TopBar'
import { PageCover } from './components/GameCover'
import { Scene } from './components/Scene'
import { SettingsView } from './components/SettingsView'
import { Looks } from './components/Looks'
import { SkillsView } from './components/SkillsView'
import { SourceBadge } from './components/SourceBadge'
import { ShowOverGame } from './components/CardsHelp'
import { BannersView } from './components/BannersView'
import { CodesView } from './components/CodesView'
import { AccountView } from './components/AccountView'
import { GuidesView, newGuidePlace, type GuidePlace } from './components/GuidesView'
import { CharacterList, type ListChoice } from './components/CharacterList'
import { BenchView } from './components/BenchView'
import { CostsView } from './components/CostsView'
import { Tabs } from './components/Tabs'
import { MusicPlayer, PlayerSlot, PlayerVideo } from './components/MusicPlayer'
import { GuideSilence } from './components/musicContext'
import { THEMES } from './themes'
import type { KeptScroll as KeptPlace, KeptView } from './themes/types'

type Tab = 'characters' | 'banners' | 'tier' | 'guides' | 'codes' | 'account'
const TABS: { id: Tab; label: string }[] = [
  { id: 'characters', label: 'Characters' },
  { id: 'banners', label: 'Banners' },
  { id: 'tier', label: 'Tier list' },
  { id: 'guides', label: 'Guides' },
  { id: 'codes', label: 'Codes' },
  { id: 'account', label: 'Account' }
]

const NOT_LOADED = 'Gacha Hub could not load all its files'

function NotLoadedAdvice(): React.JSX.Element {
  return (
    <>
      <p>
        An antivirus or another program may be holding them, or some are missing. Your settings and
        data are safe.
      </p>
      <p>Wait a moment: Gacha Hub keeps trying and opens as soon as it can.</p>
      <p>
        If this page stays, close Gacha Hub and open it again. If it comes back, allow Gacha Hub in
        your antivirus or copy the program here again.
      </p>
    </>
  )
}

function App(): React.JSX.Element {
  const {
    settings,
    previewTheme,
    saveFailed,
    unreadableSettings,
    notLoaded,
    sourcesNotLoaded,
    oldSettingsInUse
  } = useStore()
  const [picked, setPicked] = useState<GameId | null>(null)
  // one that was removed is not in the list any more
  const game = GAMES.some((g) => g.id === picked) ? picked : settings?.lastGame
  const theme = previewTheme ?? (settings && game && themeFor(settings, game))
  const animated = theme && isAnimated(theme) ? theme : null
  const light = Boolean(animated && settings?.light)
  const still = settings?.motion === false
  const noFade = settings?.pageFade === false
  const noRise = settings?.listMotion === false
  const [tab, setTab] = useState<Tab>('characters')
  const [view, setView] = useState<'game' | 'settings'>('game')
  const [openId, setOpen] = useState<string | null>(null)
  /** the figure picked on the page of a character, if not its first one */
  const [look, setLook] = useState<{ of: string; picture: string } | null>(null)
  const shownId = useRef<string | null>(null)
  const setOpenId = useCallback((id: string | null): void => {
    const card = pictureOf(id ?? shownId.current)
    shownId.current = id
    // the picture of the card grows into the portrait, and goes back to its place
    smoothly(() => setOpen(id), id ? { from: card, to: portrait } : { from: portrait, to: card })
  }, [])
  const [search, setSearch] = useState('')
  const [choice, setChoice] = useState<ListChoice>({ categories: [], sort: 'source' })
  /** the lists of each game as they were left; changed without drawing anything again */
  const [keptViews] = useState(() => new Map<GameId, KeptView>())
  /** the same for the guides */
  const [guidePlaces] = useState(() => new Map<GameId, GuidePlace>())
  const progress = useImageProgress()
  const narrow = useNarrow()
  const [menu, setMenu] = useState(false)
  /** One step back, for the button of a phone: menu, character or settings, first tab. */
  const back = useEffectEvent((): boolean => {
    if (menu) setMenu(false)
    else if (view === 'settings') smoothly(() => setView('game'))
    else if (openId !== null) setOpenId(null)
    else if (tab !== 'characters') smoothly(() => setTab('characters'))
    else return false
    return true
  })
  useEffect(() => {
    if (window.phone) window.phone.back = () => back()
  }, [])

  useEffect(() => initStore(), [])
  // with the page it belongs to, never a moment later: a change of game may bring another theme
  useLayoutEffect(() => {
    const root = document.documentElement
    if (!theme) return
    root.dataset.theme = theme
    root.toggleAttribute('data-animated', animated !== null)
    root.toggleAttribute('data-light', light)
    root.toggleAttribute('data-still', still)
    root.toggleAttribute('data-no-fade', noFade)
    root.toggleAttribute('data-no-rise', noRise)
  }, [theme, animated, light, still, noFade, noRise])

  if (!settings && notLoaded)
    return (
      <div className="startup-error" role="alert">
        <h1>{NOT_LOADED}</h1>
        <NotLoadedAdvice />
      </div>
    )
  if (!settings && unreadableSettings)
    return (
      <div className="startup-error" role="alert">
        <h1>Your settings cannot be read</h1>
        <p>
          File: <code>{unreadableSettings}</code>
        </p>
        <p>
          Close any other program that is using it, check that you have permission to read it and,
          if a folder has that name, move the folder elsewhere. Nothing has been changed.
        </p>
        <p>Gacha Hub keeps trying and opens as soon as the file can be read.</p>
      </div>
    )
  if (!settings || !game || !theme) return <p className="startup-wait">Loading…</p>

  const select = (g: GameId): void => {
    setMenu(false)
    smoothly(() => {
      setPicked(g)
      setView('game')
      setOpen(null)
      if (g !== game) {
        setSearch('')
        // the order is a habit, the categories a question about one game
        setChoice((cur) => ({ ...cur, categories: [] }))
      }
    })
    void updateSettings({ lastGame: g })
  }
  return (
    <MusicPlayer
      // starts again with the real settings
      key={oldSettingsInUse ? 'defaults' : 'settings'}
      game={game}
      settings={settings.music}
      theme={theme}
      onSave={(music) => void updateSettings({ music })}
    >
      <GuideSilence />
      <div className="shell">
        {animated && (
          <Scene
            theme={animated}
            light={light}
            still={still}
            // where there is text to read it steps back
            quiet={view === 'settings' || openId !== null || tab !== 'characters'}
            effect={settings.pageEffect}
            game={game}
            place={view === 'settings' ? view : `${game}/${tab}/${openId ?? ''}`}
          />
        )}
        {narrow && (
          <TopBar
            game={game}
            title={view === 'settings' ? 'Settings' : undefined}
            open={menu}
            onToggle={() => setMenu(!menu)}
          />
        )}
        {narrow && menu && (
          <button
            type="button"
            className="drawer-shade"
            aria-label="Close the menu"
            onClick={() => setMenu(false)}
          />
        )}
        <div className="shell-side" data-open={menu ? '' : undefined}>
          <Sidebar
            current={game}
            onSelect={select}
            onSettings={() => {
              setMenu(false)
              smoothly(() => setView('settings'))
            }}
            progress={progress}
          />
          {!narrow && <PlayerVideo />}
          <PlayerSlot slot="sidebar" />
        </div>
        <div className="shell-main">
          <PlayerSlot slot="top" />
          <div className="page-area">
            {/* the scene has the place of the cover, not that of the open character */}
            {(!animated || (view === 'game' && openId)) && (
              <PageCover
                game={game}
                openId={view === 'game' ? openId : null}
                picture={look?.of === openId ? look?.picture : undefined}
              />
            )}
            <main>
              {sourcesNotLoaded && (
                <div className="form-error" role="alert">
                  <p>
                    <strong>{NOT_LOADED}</strong>
                  </p>
                  <NotLoadedAdvice />
                </div>
              )}
              {oldSettingsInUse && (
                <p className="form-error" role="alert">
                  The settings of the earlier version are in use by another program: close it. Until
                  then Gacha Hub shows the default ones, saves no change and keeps trying.
                </p>
              )}
              {saveFailed && (
                <p className="form-error" role="alert">
                  Your last change could not be saved.
                </p>
              )}
              <GameArea
                game={game}
                theme={theme}
                tab={tab}
                onTab={(t) =>
                  smoothly(() => {
                    setTab(t)
                    setOpen(null)
                  })
                }
                view={view}
                openId={openId}
                setOpenId={setOpenId}
                look={look}
                setLook={setLook}
                search={search}
                setSearch={setSearch}
                choice={choice}
                setChoice={setChoice}
                keptViews={keptViews}
                guidePlaces={guidePlaces}
                onGame={select}
              />
            </main>
          </div>
          {narrow && <PlayerVideo />}
          <PlayerSlot slot="bottom" />
        </div>
      </div>
    </MusicPlayer>
  )
}

/** A source that has nothing about an added game, and never had. */
const isAbsent = (s: SourceState): boolean =>
  isAddedId(s.providerId.split('.')[0]) && s.state === 'error' && s.errorCode === 'not-found'
const KIND: Partial<Record<Tab, SourceState['kind']>> = {
  tier: 'tier',
  guides: 'farming',
  codes: 'codes',
  banners: 'banners'
}
/** All the sources of a tab have answered that they do not have the game. */
const hasNothing = (sources: SourceState[], tab: Tab): boolean => {
  const own = sources.filter((s) => s.kind === KIND[tab])
  return own.length > 0 && own.every(isAbsent)
}

/** The large picture of a character page, in any theme. */
const portrait = (): HTMLElement | null =>
  document.querySelector('main :is(.part-portrait, .coll-portrait, .cine-art, .tact-file > img)')
const pictureOf = (id: string | null) => (): HTMLElement | null | undefined =>
  [...document.querySelectorAll<HTMLElement>('main [data-character]')]
    .find((b) => b.dataset.character === id)
    ?.querySelector('img')

function GameArea({
  game,
  theme,
  tab: picked,
  onTab,
  view,
  openId,
  setOpenId,
  look,
  setLook,
  search,
  setSearch,
  choice,
  setChoice,
  keptViews,
  guidePlaces,
  onGame
}: {
  game: GameId
  theme: Settings['theme']
  tab: Tab
  onTab: (t: Tab) => void
  view: 'game' | 'settings'
  openId: string | null
  setOpenId: (id: string | null) => void
  look: { of: string; picture: string } | null
  setLook: (look: { of: string; picture: string }) => void
  search: string
  setSearch: (text: string) => void
  choice: ListChoice
  setChoice: (choice: ListChoice) => void
  keptViews: Map<GameId, KeptView>
  guidePlaces: Map<GameId, GuidePlace>
  onGame: (g: GameId) => void
}): React.JSX.Element {
  const { settings, data: store, refreshing } = useStore()
  const info = GAMES.find((g) => g.id === game)!
  const data = useGameData(game)
  const guides = useGuides(game)
  const found = useSearch(data.characters, search)
  const categories = useMemo(
    () =>
      categoriesOf(
        data.characters,
        data.tiers.filter((t) => !t.experimental)
      ),
    [data.characters, data.tiers]
  )
  const { showcase, state: accountState } = useShowcase(game)
  const { build, state: buildState } = useBuild(game, openId)
  const { costs, state: costsState } = useCosts(game, openId)
  useAutoLink(game)
  const keepView = useCallback(
    (changed: KeptView) => void keptViews.set(game, { ...keptViews.get(game), ...changed }),
    [keptViews, game]
  )
  const guidePlace = useCallback(
    () => guidePlaces.get(game) ?? newGuidePlace(),
    [guidePlaces, game]
  )
  const keepGuide = useCallback(
    (changed: Partial<GuidePlace>) => void guidePlaces.set(game, { ...guidePlace(), ...changed }),
    [guidePlaces, guidePlace, game]
  )
  const keepGrid = useCallback((grid: KeptPlace) => keepView({ grid }), [keepView])
  const open = data.characters.find((c) => c.id === openId)
  const skills = useSkills(open, data.characters)
  // Gone from the roster: closed for good, or its page would open by itself if a later refresh brought it back.
  const gone = openId !== null && data.characters.length > 0 && !open
  useEffect(() => {
    if (gone) setOpenId(null)
  }, [gone, setOpenId])
  /** character whose page was just left with Back: its button in the list takes the focus */
  const leftWithBack = useRef<string | null>(null)
  useEffect(() => {
    const id = leftWithBack.current
    leftWithBack.current = null
    if (openId !== null || id === null) return
    const buttons = document.querySelectorAll<HTMLElement>('main [data-character]')
    ;[...buttons].find((b) => b.dataset.character === id)?.focus({ preventScroll: true })
  }, [openId])
  if (!settings) return <></>
  const views = THEMES[theme].views

  if (view === 'settings')
    return (
      <SettingsView
        game={game}
        settings={settings}
        theme={theme}
        sources={data.sources}
        onUpdate={updateSettings}
        onSource={saveSource}
        onGame={onGame}
      />
    )
  if (!info.implemented) return <p className="coming-soon">Coming soon</p>

  // of an added game every source is tried: one that does not cover it is no trouble to tell
  const sources = data.sources.filter((s) => !isAbsent(s))
  const kindStates = (kind: string): SourceState[] => sources.filter((s) => s.kind === kind)
  const tabs = TABS.filter(
    (t) => (t.id !== 'account' || GAME_DATA[game].account) && !hasNothing(data.sources, t.id)
  )
  // the tab left open in another game may not exist here
  const tab = tabs.some((t) => t.id === picked) ? picked : 'characters'
  const shown = tab === 'characters' || tab === 'tier' || tab === 'banners' ? open : undefined
  const linkedList = LINKED_TIER_LIST[game]

  return (
    <>
      <h1>{info.name}</h1>
      <Tabs tabs={tabs} current={tab} onSelect={onTab} />
      {refreshing && data.sources.length === 0 && (
        <p className="loading" role="status">
          Downloading…
        </p>
      )}
      {/* in the tab it was opened from, where Back returns */}
      {shown && (
        <>
          <button
            type="button"
            className="shell-button"
            onClick={() => {
              leftWithBack.current = shown.id
              setOpenId(null)
            }}
          >
            Back
          </button>
          {window.overlay && isCardGame(game) && <ShowOverGame game={game} character={shown} />}
          {shown.looks && (
            <Looks
              key={`looks-${shown.id}`}
              looks={shown.looks}
              picked={look?.of === shown.id ? look.picture : shown.looks[0].picture}
              onPick={(picture) => smoothly(() => setLook({ of: shown.id, picture }))}
            />
          )}
          <views.CharacterDetail
            character={look?.of === shown.id ? { ...shown, portrait: look.picture } : shown}
            build={build}
            buildState={buildState}
            owned={data.owned.has(shown.id)}
            onToggleOwned={() => void saveOwned(game, shown.id, !data.owned.has(shown.id))}
            showcase={showcase?.characters.find((c) => c.id === shown.id)}
            characters={data.characters}
            ownedSet={data.owned}
            rankedAs={rankedNames(data.tiers, shown.id)}
            onOpen={setOpenId}
          />
          {hasBench(game) && !settings.disabledProviders.includes(`${game}.bench`) && (
            <BenchView
              key={`bench-${shown.id}`}
              game={game}
              character={shown}
              build={build}
              mine={showcase?.characters.find((c) => c.id === shown.id)}
            />
          )}
          <CostsView key={`costs-${shown.id}`} costs={costs} state={costsState} />
          {skills && <SkillsView key={shown.id} entry={skills} />}
        </>
      )}
      {tab === 'characters' && !shown && (
        <>
          {kindStates('characters').map((s) => (
            <SourceBadge key={s.providerId} source={s} />
          ))}
          {isAddedId(game) && kindStates('characters').length === 0 && (
            <p role="status">Looking for the characters…</p>
          )}
          {data.characters.length > 0 && (
            <CharacterList
              key={game}
              characters={data.characters}
              found={found}
              categories={categories}
              search={search}
              onSearch={setSearch}
              choice={choice}
              onChoice={setChoice}
              kept={keptViews.get(game)?.grid}
              onKeep={keepGrid}
              Grid={views.CharacterGrid}
              owned={data.owned}
              onOpen={setOpenId}
            />
          )}
        </>
      )}
      {tab === 'banners' && !shown && (
        <BannersView
          game={game}
          sources={kindStates('banners').map((state) => ({
            state,
            report: (store[state.providerId] as BannerReport | null | undefined) ?? null
          }))}
          characters={data.characters}
          onOpen={setOpenId}
        />
      )}
      {tab === 'tier' && !shown && (
        <>
          {linkedList && (
            <button
              type="button"
              className="shell-button"
              onClick={() => void window.hub.openExternal(linkedList.url)}
            >
              Open on {linkedList.label}
            </button>
          )}
          {data.tiers.length === 0 && <p>No tier list available.</p>}
          <views.TierListView
            key={game}
            tiers={data.tiers}
            sources={data.tierSources.map((t) => t.state)}
            characters={data.characters}
            search={search}
            onSearch={setSearch}
            owned={data.owned}
            kept={keptViews.get(game)}
            onKeep={keepView}
            onOpen={setOpenId}
          />
        </>
      )}
      {tab === 'guides' && (
        <GuidesView
          key={game}
          game={game}
          guides={guides}
          sources={sources}
          characters={data.characters}
          owned={data.owned}
          place={guidePlace}
          onKeep={keepGuide}
        />
      )}
      {tab === 'codes' && (
        <CodesView
          game={game}
          codes={data.codes}
          sources={kindStates('codes').map((s) => {
            const r = store[s.providerId] as
              { sourceUpdated?: string; retired?: boolean } | null | undefined
            return { ...s, sourceUpdated: r?.sourceUpdated, retired: r?.retired }
          })}
        />
      )}
      {tab === 'account' && <AccountView game={game} showcase={showcase} state={accountState} />}
    </>
  )
}

export default App
