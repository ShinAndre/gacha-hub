import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { INSTALLED, installedData, keepDataBeside } from '../../src/main/home'

let root: string
let exe: string
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'gh-home-'))
  exe = join(root, 'app', 'Gacha Hub.exe')
  await mkdir(join(root, 'app'))
})
afterEach(() => rm(root, { recursive: true, force: true }))
const mark = (text = '{"oldData":"C:\\\\Roaming"}'): Promise<void> =>
  writeFile(join(root, 'app', INSTALLED), text)

const fakeApp = (
  options: { packaged?: boolean; flag?: boolean } = {}
): { paths: Record<string, string>; app: never } => {
  const paths: Record<string, string> = {}
  const app = {
    isPackaged: options.packaged ?? true,
    commandLine: { hasSwitch: (s: string) => s === 'user-data-dir' && options.flag === true },
    getPath: () => exe,
    setPath: (name: string, path: string) => void (paths[name] = path),
    setAppLogsPath: (path: string) => void (paths.logs = path)
  }
  return { paths, app: app as never }
}

it('the data folder is the one beside the program, where the installation left its mark', async () => {
  expect(installedData(exe)).toBeNull()
  await mark()
  expect(installedData(exe)).toEqual({
    dir: join(root, 'user-data'),
    oldFolders: ['C:\\Roaming\\gacha-hub', 'C:\\Roaming\\app']
  })
})
it.each(['', '{', 'null', '{"oldData":5}', '{"oldData":"relative"}'])(
  'a mark that says %j still counts, without earlier data',
  async (text) => {
    await mark(text)
    expect(installedData(exe)).toEqual({ dir: join(root, 'user-data'), oldFolders: [] })
  }
)

it('everything Electron writes goes there', async () => {
  await mark()
  await mkdir(join(root, 'user-data'))
  const { app, paths } = fakeApp()
  expect(keepDataBeside(app)).toBeNull()
  const dir = join(root, 'user-data')
  expect(paths).toEqual({
    userData: dir,
    sessionData: dir,
    crashDumps: join(dir, 'Crashpad'),
    logs: join(dir, 'logs')
  })
})
it('nothing changes without the mark, in development, or with a folder given by hand', async () => {
  await mkdir(join(root, 'user-data'))
  const plain = fakeApp()
  expect(keepDataBeside(plain.app)).toBeNull()
  await mark()
  const dev = fakeApp({ packaged: false })
  const byHand = fakeApp({ flag: true })
  expect([keepDataBeside(dev.app), keepDataBeside(byHand.app)]).toEqual([null, null])
  expect([plain.paths, dev.paths, byHand.paths]).toEqual([{}, {}, {}])
})
it('a folder that is missing or cannot be written is said, never replaced by another one', async () => {
  await mark()
  const missing = fakeApp()
  expect(keepDataBeside(missing.app)).toContain(join(root, 'user-data'))
  expect(missing.paths).toEqual({})
  await writeFile(join(root, 'user-data'), 'a file in the way')
  const blocked = fakeApp()
  expect(keepDataBeside(blocked.app)).toMatch(/cannot write/)
  expect(blocked.paths).toEqual({})
})
