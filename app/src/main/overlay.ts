import { BrowserWindow, desktopCapturer, globalShortcut, screen, type IpcMain } from 'electron'
import { is } from '@electron-toolkit/utils'
import { join } from 'node:path'
import { z } from 'zod'
import { guardWindow } from './youtube'

/** The title of the official PC version, and of its launcher: the page keeps the larger of the two. */
const GAME = 'Arknights'

const ChoiceSchema = z.object({
  stageId: z.string().regex(/^[\w-]+$/),
  squadId: z.number().int().positive().nullable()
})
export type OverlayChoice = z.infer<typeof ChoiceSchema>

/** They are taken from every program, so only while the overlay is open. */
export const KEYS = { back: 'F6', next: 'F7', hide: 'F8', move: 'F9' } as const

const SIZE = { width: 340, height: 640 }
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

/** The window over the game. It only shows: clicks go through it, and it never takes the keyboard from the game. */
export function createOverlay(getMain: () => BrowserWindow | null): {
  register: (ipcMain: Pick<IpcMain, 'handle'>) => void
  getWindow: () => BrowserWindow | null
  close: () => void
} {
  let win: BrowserWindow | null = null
  let place = 0

  const close = (): void => win?.close()

  const move = (): void => {
    const primary = screen.getPrimaryDisplay()
    const all = [primary, ...screen.getAllDisplays().filter((d) => d.id !== primary.id)]
    const spots = places(all.map((d) => d.bounds))
    place %= spots.length
    win?.setBounds(spots[place])
  }

  const press = {
    back: () => win?.webContents.send('overlay:key', 'back'),
    next: () => win?.webContents.send('overlay:key', 'next'),
    hide: () => (win?.isVisible() ? win.hide() : win?.showInactive()),
    move: () => {
      place++
      move()
    }
  }

  const open = async (choice: OverlayChoice): Promise<void> => {
    close()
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
    made.setIgnoreMouseEvents(true)
    made.setAlwaysOnTop(true, 'screen-saver')
    guardWindow(made, () => {})
    move()
    const taken = (Object.keys(KEYS) as (keyof typeof KEYS)[]).filter(
      (k) => !globalShortcut.register(KEYS[k], press[k])
    )
    made.on('closed', () => {
      // another one may be open by now, with the same keys
      if (win !== made) return
      win = null
      for (const key of Object.values(KEYS)) globalShortcut.unregister(key)
      const main = getMain()
      if (main && !main.isDestroyed()) main.webContents.send('overlay:closed')
    })
    const query = {
      theme: 'rhodes',
      stage: choice.stageId,
      squad: String(choice.squadId ?? ''),
      taken: taken.map((k) => KEYS[k]).join(' ')
    }
    if (is.dev && process.env['ELECTRON_RENDERER_URL'])
      await made.loadURL(`${process.env['ELECTRON_RENDERER_URL']}?${new URLSearchParams(query)}`)
    else await made.loadFile(join(__dirname, '../renderer/index.html'), { query })
    if (!made.isDestroyed()) made.showInactive()
  }

  return {
    close,
    getWindow: () => win,
    register: (ipcMain) => {
      ipcMain.handle('overlay:open', (_e, choice: unknown) => open(ChoiceSchema.parse(choice)))
      ipcMain.handle('overlay:close', () => close())
      ipcMain.handle('overlay:findGame', async () => {
        const windows = await desktopCapturer.getSources({
          types: ['window'],
          thumbnailSize: { width: 0, height: 0 }
        })
        return windows.filter((w) => w.name.trim() === GAME).map((w) => w.id)
      })
    }
  }
}
