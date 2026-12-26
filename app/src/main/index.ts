import { app, dialog, shell, BrowserWindow, ipcMain, protocol, screen, session } from 'electron'
import { rm } from 'node:fs/promises'
import { join } from 'path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import { isAnimated, themeFor } from '../shared/game-themes'
import { backgroundOf } from '../shared/theme-background'
import { createBackend } from './backend'
import { firstLook } from './first-look'
import { gameEyes } from './game-eyes'
import { keepDataBeside } from './home'
import { registerImageProtocol } from './images'
import { registerHub } from './hub'
import { registerMusicProtocol } from './music'
import { askToCloseOldApp } from './old-app'
import { onlyInstance } from './one-instance'
import { createOverlay } from './overlay'
import { holdQuit } from './quit'
import { bringOldData } from './user-data'
import { followDisplay, windowSize } from './window-size'
import { APP_ID, guardSession, guardWindow } from './youtube'

// Must run before app ready.
protocol.registerSchemesAsPrivileged([
  { scheme: 'img', privileges: { secure: true, supportFetchAPI: true } },
  // stream: media elements need it to play and seek. standard: without it an <audio> on this scheme
  // crashes the renderer (Electron 44).
  {
    scheme: 'music',
    privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true }
  }
])

let mainWin: BrowserWindow | null = null

/** Resolves when the first window is on screen, or will never be. */
let windowShown: () => void
const shown = new Promise<void>((done) => (windowShown = done))

const backend = createBackend(shown, async () => {
  const userData = app.getPath('userData')
  await bringOldData(userData)
  return (await import('./ipc')).createAppHandlers({
    userData,
    getWindow: () => mainWin,
    // seen at the edges while the window is being enlarged
    onTheme: (settings) => mainWin?.setBackgroundColor(backgroundOf(settings))
  })
})

const overlay = createOverlay({
  getMain: () => mainWin,
  openExternal: (url) => void shell.openExternal(url),
  ...gameEyes(backend)
})

function createWindow(): void {
  const look = firstLook(join(app.getPath('userData'), 'settings.json'))
  const { intro, introVoice } = look
  const theme = themeFor(look, look.lastGame)
  const mainWindow = new BrowserWindow({
    ...windowSize(screen.getPrimaryDisplay().workArea),
    show: false,
    // the packaged app has it in its exe
    ...(app.isPackaged ? {} : { icon: join(__dirname, '../../build/icon.ico') }),
    autoHideMenuBar: true,
    backgroundColor: backgroundOf(look),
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
  followDisplay(mainWindow, screen)
  mainWindow.on('closed', () => {
    if (mainWin === mainWindow) mainWin = null
    // it would keep the app open
    overlay.close()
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

  const query = {
    theme,
    ...(look.light && isAnimated(theme) ? { light: 'on' } : {}),
    intro: intro ? 'on' : 'off',
    voice: introVoice ? 'on' : 'off'
  }
  // `npm run dev` serves the page from an address of its own.
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(`${process.env['ELECTRON_RENDERER_URL']}?${new URLSearchParams(query)}`)
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'), { query })
  }
}

const askToTryAgain = async (): Promise<boolean> => {
  const { response } = await dialog.showMessageBox({
    type: 'info',
    title: 'Gacha Hub',
    message: 'The earlier Gacha Hub is still open.',
    detail:
      'Close it first: this one copies your settings from it, and later changes there would be lost. Then choose "Try again".',
    buttons: ['Try again', 'Quit'],
    defaultId: 0,
    cancelId: 1
  })
  return response === 0
}

const start = async (): Promise<void> => {
  electronApp.setAppUserModelId(APP_ID)
  if (!(await askToCloseOldApp(app.getPath('userData'), askToTryAgain))) return app.quit()

  // F12 opens the DevTools in development; Ctrl+R does nothing in the packaged app.
  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  const userData = app.getPath('userData')
  registerImageProtocol(join(userData, 'images'))
  // the skill animations were saved here for a day: gigabytes nothing reads any more
  void rm(join(userData, 'animations'), { recursive: true, force: true }).catch(() => undefined)
  registerHub(ipcMain, backend.get)
  registerMusicProtocol(async () => (await backend.get()).getMusicDir())
  guardSession(session.defaultSession, () => mainWin, overlay.getWindow)
  overlay.register(ipcMain)

  createWindow()
  // Startup refresh: current game (settings.lastGame) first; results go to the renderer.
  void backend.start()
  overlay.watch()
}

// First of all: the lock of the single instance is kept in the data folder too.
const problem = keepDataBeside(app)
if (problem) {
  dialog.showErrorBox('Gacha Hub cannot start', problem)
  app.exit(1)
} else if (onlyInstance(app, () => mainWin)) app.whenReady().then(start)

// Settings changed just before closing are still written.
app.on(
  'will-quit',
  holdQuit(
    async () => backend.used() && (await import('./settings')).settingsSettled(),
    () => app.quit()
  )
)

app.on('window-all-closed', () => app.quit())
