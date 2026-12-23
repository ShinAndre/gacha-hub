import { app, shell, BrowserWindow, ipcMain, protocol, screen, session } from 'electron'
import { join } from 'path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import { THEME_BACKGROUND } from '../shared/theme-background'
import { firstTheme } from './first-theme'
import { registerImageProtocol } from './images'
import { registerHub } from './hub'
import type { Handlers } from './ipc'
import { registerMusicProtocol } from './music'
import { holdQuit } from './quit'
import { windowSize } from './window-size'
import { APP_ID, guardSession, guardWindow } from './youtube'

// Must run before app ready.
protocol.registerSchemesAsPrivileged([
  { scheme: 'img', privileges: { secure: true, supportFetchAPI: true } },
  // stream: media elements need it to play and seek. standard: without it an <audio> on this scheme
  // crashes the renderer (Electron 44).
  { scheme: 'music', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }
])

let mainWin: BrowserWindow | null = null

/** Resolves when the first window is on screen, or will never be. */
let windowShown: () => void
const shown = new Promise<void>((done) => (windowShown = done))

// The settings and the sources, loaded after the window is on screen: reading that much code blocks the app.
let loading: Promise<Handlers> | null = null
const backend = (): Promise<Handlers> =>
  (loading ??= shown
    .then(() => import('./ipc'))
    .then((m) => m.createBackend({ userData: app.getPath('userData'), getWindow: () => mainWin })))

function createWindow(): void {
  const theme = firstTheme(join(app.getPath('userData'), 'settings.json'))
  const mainWindow = new BrowserWindow({
    ...windowSize(screen.getPrimaryDisplay().workArea),
    show: false,
    autoHideMenuBar: true,
    backgroundColor: THEME_BACKGROUND[theme],
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      // the YouTube frame must never get the preload
      nodeIntegrationInSubFrames: false
    }
  })

  mainWin = mainWindow
  mainWindow.on('closed', () => {
    if (mainWin === mainWindow) mainWin = null
    windowShown()
  })

  // Whichever comes first: a page that has nothing to draw yet is never "ready to show".
  let opened = false
  const show = (): void => {
    if (opened || mainWindow.isDestroyed()) return
    opened = true
    mainWindow.show()
    windowShown()
  }
  mainWindow.once('ready-to-show', show)
  mainWindow.webContents.once('did-stop-loading', show)

  guardWindow(mainWindow, (url) => void shell.openExternal(url))

  // `npm run dev` serves the page from an address of its own.
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(`${process.env['ELECTRON_RENDERER_URL']}?theme=${theme}`)
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'), { query: { theme } })
  }
}

app.whenReady().then(() => {
  electronApp.setAppUserModelId(APP_ID)

  // F12 opens the DevTools in development; Ctrl+R does nothing in the packaged app.
  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  const userData = app.getPath('userData')
  registerImageProtocol(join(userData, 'images'))
  registerHub(ipcMain, backend)
  registerMusicProtocol(async () => (await backend()).getMusicDir())
  guardSession(session.defaultSession, () => mainWin)

  createWindow()
  // Startup refresh: current game (settings.lastGame) first; results go to the renderer.
  void backend().then((b) => b.startupRefresh())
})

// Settings changed just before closing are still written.
app.on(
  'will-quit',
  holdQuit(
    async () => loading && (await import('./settings')).settingsSettled(),
    () => app.quit()
  )
)

app.on('window-all-closed', () => app.quit())
