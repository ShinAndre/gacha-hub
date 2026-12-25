import { BrowserWindow, desktopCapturer, globalShortcut, screen, type IpcMain } from 'electron'
import { is } from '@electron-toolkit/utils'
import { join } from 'node:path'
import { z } from 'zod'
import { themeOfGame } from '../shared/game-themes'
import { CARD_GAMES, type CardGame } from '../shared/over-game'
import type { Face } from '../shared/read-cards'
import type { TextReader } from './text-reader'
import { guardWindow } from './youtube'

/** The title of the official PC version, and of its launcher: the page keeps the larger of the two. */
const GAME = 'Arknights'

const StageIdSchema = z.string().regex(/^[\w-]+$/)
const ChoiceSchema = z.object({
  /** null: it is recognised on the screen */
  stageId: StageIdSchema.nullable(),
  /** null: the one that suits the operators best */
  squadId: z.number().int().positive().nullable()
})
export type OverlayChoice = z.infer<typeof ChoiceSchema>

const CardGameSchema = z.enum(CARD_GAMES)

const MOST_PIXELS = 1_000_000
const PictureSchema = z
  .object({
    w: z.number().int().positive(),
    h: z.number().int().positive(),
    px: z.instanceof(Uint8Array)
  })
  .refine(({ w, h, px }) => w * h === px.length && px.length <= MOST_PIXELS)

/** How often the window of the game is looked for, and how many times in a row it is missing before the overlay closes. */
const LOOK_EVERY = 5000
const GONE = 3

/** They are taken from every program, so only while the overlay is open. */
export const KEYS = { back: 'F6', next: 'F7', hide: 'F8', move: 'F9', guide: 'F10' } as const

const SIZE = { width: 340, height: 640 }
const GUIDE = { width: 500, height: 480 }
const EDGE = 12

type Box = { x: number; y: number; width: number; height: number }

/** Where the overlay may stand: the left and right side of each display, the one of the game first. */
export function places(displays: Box[]): Box[] {
  return displays.flatMap((d) => {
    const size = { width: SIZE.width, height: Math.min(SIZE.height, d.height - 2 * EDGE) }
    // under the buttons of the game, over its row of operators
    const y = d.y + Math.min(Math.round(d.height * 0.17), d.height - size.height - EDGE)
    return [
      { ...size, x: d.x + EDGE, y },
      { ...size, x: d.x + d.width - size.width - EDGE, y }
    ]
  })
}

async function findGame(): Promise<string[]> {
  const windows = await desktopCapturer.getSources({
    types: ['window'],
    thumbnailSize: { width: 0, height: 0 }
  })
  return windows.filter((w) => w.name.trim() === GAME).map((w) => w.id)
}

export interface OverlayDeps {
  getMain: () => BrowserWindow | null
  /** it opens by itself with the game */
  isAutomatic: () => Promise<boolean>
  getFaces: () => Promise<Face[]>
  /** closed when the overlay is */
  openTextReader: () => TextReader
  openExternal: (url: string) => void
}

/** The window over the game. It only shows: clicks go through it, and it never takes the keyboard from the game. */
export function createOverlay({
  getMain,
  isAutomatic,
  getFaces,
  openTextReader,
  openExternal
}: OverlayDeps): {
  register: (ipcMain: Pick<IpcMain, 'handle'>) => void
  /** Opens it with the game and closes it with the game, from now on. Returns what ends that. */
  watch: () => () => void
  getWindow: () => BrowserWindow | null
  close: () => void
} {
  let win: BrowserWindow | null = null
  /** the video guides: a window like any other, over the game */
  let guide: { win: BrowserWindow; stageId: string } | null = null
  /** what the open window is about: the match of Arknights, or the cards of another game */
  let about: 'ak' | CardGame = 'ak'
  let place = 0
  let reader: TextReader | null = null
  /** closed by hand: it stays closed until the game is opened again */
  let dismissed = false
  /** F8 */
  let hidden = false
  /** there is something to show */
  let wanted = false

  const close = (): void => {
    guide?.win.close()
    win?.close()
  }
  const tellMain = (channel: string, value?: string): void => {
    const main = getMain()
    if (main && !main.isDestroyed()) main.webContents.send(channel, value)
  }

  const move = (): void => {
    const primary = screen.getPrimaryDisplay()
    const all = [primary, ...screen.getAllDisplays().filter((d) => d.id !== primary.id)]
    const spots = places(all.map((d) => d.bounds))
    place %= spots.length
    win?.setBounds(spots[place])
  }

  const load = (into: BrowserWindow, query: Record<string, string>): Promise<void> =>
    is.dev && process.env['ELECTRON_RENDERER_URL']
      ? into.loadURL(`${process.env['ELECTRON_RENDERER_URL']}?${new URLSearchParams(query)}`)
      : into.loadFile(join(__dirname, '../renderer/index.html'), { query })

  /** The same key closes it; for another stage it changes video. */
  const toggleGuide = async (stageId: string): Promise<void> => {
    if (!win) return
    const same = guide?.stageId === stageId
    guide?.win.close()
    if (same) return
    // on the other side of the same display
    const { x, y, width } = win.getBounds()
    const { bounds } = screen.getDisplayMatching(win.getBounds())
    const onLeft = x + width / 2 < bounds.x + bounds.width / 2
    const made = new BrowserWindow({
      ...GUIDE,
      x: onLeft ? bounds.x + bounds.width - GUIDE.width - EDGE : bounds.x + EDGE,
      y,
      show: false,
      minWidth: 320,
      minHeight: 280,
      autoHideMenuBar: true,
      title: 'Video guide',
      webPreferences: {
        preload: join(__dirname, '../preload/index.js'),
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        nodeIntegrationInSubFrames: false,
        // the key that opens it is pressed over the game, not in this window
        autoplayPolicy: 'no-user-gesture-required'
      }
    })
    guide = { win: made, stageId }
    made.setAlwaysOnTop(true, 'screen-saver')
    guardWindow(made, openExternal)
    made.on('page-title-updated', (e) => e.preventDefault())
    made.on('closed', () => {
      if (guide?.win !== made) return
      guide = null
      tellMain('overlay:guide', '')
    })
    tellMain('overlay:guide', 'open')
    // the game keeps the keyboard
    made.showInactive()
    await load(made, { theme: 'rhodes', guide: stageId })
  }

  const press = {
    back: () => win?.webContents.send('overlay:key', 'back'),
    next: () => win?.webContents.send('overlay:key', 'next'),
    guide: () => win?.webContents.send('overlay:key', 'guide'),
    hide: () => {
      hidden = !hidden
      show()
    },
    move: () => {
      place++
      move()
    }
  }

  const freeKeys = (): void => {
    for (const key of Object.values(KEYS)) globalShortcut.unregister(key)
  }
  /** The keys are taken only while there is something to show, also when it is hidden: F8 brings it back. */
  const show = (): void => {
    if (!win) return
    if (wanted && !hidden) win.showInactive()
    else win.hide()
  }
  const want = (yes: boolean): void => {
    if (!win || yes === wanted) return
    wanted = yes
    if (yes) {
      const taken = (Object.keys(KEYS) as (keyof typeof KEYS)[]).filter(
        (k) => !globalShortcut.register(KEYS[k], press[k])
      )
      win.webContents.send('overlay:taken', taken.map((k) => KEYS[k]).join(' '))
    } else freeKeys()
    show()
  }

  const open = (choice: OverlayChoice): Promise<void> =>
    openWindow('ak', {
      overlay: 'on',
      stage: choice.stageId ?? '',
      squad: String(choice.squadId ?? '')
    })
  /** The cards of the characters picked in the app. This window never looks at the game, nor for it. */
  const openCards = async (game: CardGame): Promise<void> => {
    if (win && about === game) win.webContents.send('overlay:key', 'team')
    else await openWindow(game, { cards: game })
  }

  const openWindow = async (what: typeof about, query: Record<string, string>): Promise<void> => {
    close()
    // the window before this one may still be closing, with the same keys
    freeKeys()
    const made = new BrowserWindow({
      ...SIZE,
      show: false,
      frame: false,
      transparent: true,
      resizable: false,
      focusable: false,
      skipTaskbar: true,
      hasShadow: false,
      title: 'Gacha Hub overlay',
      webPreferences: {
        preload: join(__dirname, '../preload/index.js'),
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        // it reads the game also while it is hidden
        backgroundThrottling: false
      }
    })
    win = made
    about = what
    hidden = wanted = false
    made.setIgnoreMouseEvents(true)
    made.setAlwaysOnTop(true, 'screen-saver')
    guardWindow(made, () => {})
    move()
    made.on('closed', () => {
      // another one may be open by now, with the same keys
      if (win !== made) return
      win = null
      freeKeys()
      reader?.close()
      reader = null
      tellMain('overlay:closed')
    })
    await load(made, { theme: themeOfGame(what) ?? 'rhodes', ...query })
    if (!made.isDestroyed()) tellMain('overlay:opened', what)
  }

  const watch = (): (() => void) => {
    let timer: NodeJS.Timeout
    let ended = false
    let missing = 0
    const turn = async (): Promise<void> => {
      // the cards of another game stay until they are closed
      if (win && about !== 'ak') missing = 0
      else if (win || (await isAutomatic())) {
        missing = (await findGame()).length > 0 ? 0 : missing + 1
        if (missing === 0 && !win && !dismissed && !ended)
          await open({ stageId: null, squadId: null })
        if (missing >= GONE) {
          dismissed = false
          close()
        }
      }
    }
    const next = (): void => {
      timer = setTimeout(() => {
        void turn()
          .catch((e) => console.error('game not looked for', e))
          .then(() => !ended && next())
      }, LOOK_EVERY)
    }
    next()
    return () => {
      ended = true
      clearTimeout(timer)
    }
  }

  return {
    close,
    watch,
    getWindow: () => win,
    register: (ipcMain) => {
      ipcMain.handle('overlay:open', (_e, choice: unknown) => {
        dismissed = false
        return open(ChoiceSchema.parse(choice))
      })
      ipcMain.handle('overlay:cards', (_e, game: unknown) => openCards(CardGameSchema.parse(game)))
      ipcMain.handle('overlay:close', () => {
        if (about === 'ak') dismissed = true
        close()
      })
      ipcMain.handle('overlay:guide', (_e, stageId: unknown) =>
        toggleGuide(StageIdSchema.parse(stageId))
      )
      ipcMain.handle('overlay:isOpen', () => (win ? about : ''))
      ipcMain.handle('overlay:findGame', findGame)
      ipcMain.handle('overlay:show', (_e, yes: unknown) => want(yes === true))
      ipcMain.handle('overlay:faces', getFaces)
      ipcMain.handle('overlay:readText', (_e, picture: unknown) => {
        const checked = PictureSchema.parse(picture)
        if (!win) return ''
        reader ??= openTextReader()
        return reader.read(checked)
      })
    }
  }
}
