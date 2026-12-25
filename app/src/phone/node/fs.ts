// node:fs for the Android app: there is no folder of an earlier version to look into at once.
export const constants = { COPYFILE_EXCL: 1 }

const none = (): never => {
  throw Object.assign(new Error('ENOENT'), { code: 'ENOENT' })
}
export {
  none as existsSync,
  none as mkdirSync,
  none as readdirSync,
  none as readFileSync,
  none as renameSync,
  none as rmSync,
  none as statSync
}
