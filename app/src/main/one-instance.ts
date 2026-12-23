import type { App, BrowserWindow } from 'electron'

/**
 * Two copies would write the same files. True for the first one; a second start brings that window forward
 * and leaves.
 */
export function onlyInstance(
  app: Pick<App, 'requestSingleInstanceLock' | 'exit' | 'relaunch' | 'on'>,
  getWindow: () => BrowserWindow | null
): boolean {
  if (!app.requestSingleInstanceLock()) {
    app.exit()
    return false
  }
  let closing = false
  let again = false
  app.on('window-all-closed', () => (closing = true))
  app.on('second-instance', () => {
    const win = getWindow()
    if (win) {
      if (win.isMinimized()) win.restore()
      win.show()
      win.focus()
    } else if (closing && !again) {
      // the last settings are being written
      again = true
      // the portable program runs from a temporary folder that is deleted when it ends
      const execPath = process.env['PORTABLE_EXECUTABLE_FILE']
      app.relaunch(execPath ? { execPath } : undefined)
    }
  })
  return true
}
