// Only createAppHandlers in ipc.ts uses Electron, and the Android app has handlers of its own (engine.ts).
export const [app, dialog, ipcMain, shell] = [null, null, null, null]
