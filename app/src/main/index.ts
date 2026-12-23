import { app, shell, BrowserWindow, ipcMain, protocol, session } from 'electron'
import { join } from 'path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import icon from '../../resources/icon.png?asset'
import { THEME_BACKGROUND } from '../shared/theme-background'
import { firstTheme } from './first-theme'
import { registerImageProtocol } from './images'
import { registerHub } from './hub'
import type { Handlers } from './ipc'
import { registerMusicProtocol } from './music'
import { holdQuit } from './quit'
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
  // Create the browser window.
  const mainWindow = new BrowserWindow({
    width: 900,
    height: 670,
    // about 480 px of page: below that the player controls under the video would not fit
    minHeight: 520,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: THEME_BACKGROUND[theme],
    ...(process.platform === 'linux' ? { icon } : {}),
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
  const show = (): void => {
    windowShown()
    if (!mainWindow.isDestroyed() && !mainWindow.isVisible()) mainWindow.show()
  }
  mainWindow.once('ready-to-show', show)
  mainWindow.webContents.once('did-stop-loading', show)

  guardWindow(mainWindow, (url) => void shell.openExternal(url))

  // HMR for renderer base on electron-vite cli.
  // Load the remote URL for development or the local html file for production.
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(`${process.env['ELECTRON_RENDERER_URL']}?theme=${theme}`)
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'), { query: { theme } })
  }
}

// This method will be called when Electron has finished
// initialization and is ready to create browser windows.
// Some APIs can only be used after this event occurs.
app.whenReady().then(() => {
  // Set app user model id for windows
  electronApp.setAppUserModelId(APP_ID)

  // Default open or close DevTools by F12 in development
  // and ignore CommandOrControl + R in production.
  // see https://github.com/alex8088/electron-toolkit/tree/master/packages/utils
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

  app.on('activate', function () {
    // On macOS it's common to re-create a window in the app when the
    // dock icon is clicked and there are no other windows open.
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

// Settings changed just before closing are still written.
app.on(
  'will-quit',
  holdQuit(
    async () => loading && (await import('./settings')).settingsSettled(),
    () => app.quit()
  )
)

// Quit when all windows are closed, except on macOS. There, it's common
// for applications and their menu bar to stay active until the user quits
// explicitly with Cmd + Q.
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

// In this file you can include the rest of your app's specific main process
// code. You can also put them in separate files and require them here.
