// Makes the app for Android phones: npm run build:apk. Only the tools of the Android SDK, in ../android-tools.
import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const app = resolve(__dirname, '..')
const tools = resolve(app, '../android-tools')
const buildTools = join(tools, 'sdk/build-tools/37.0.0')
const platform = join(tools, 'sdk/platforms/android-37.0/android.jar')
const java = (name: string): string => join(tools, 'jdk/bin', `${name}.exe`)
const source = join(app, 'android')
const out = join(app, 'out/apk')
/** For the emulator: the page can be looked into from the computer. */
const debug = process.argv.includes('--debug')

function run(program: string, ...args: string[]): void {
  execFileSync(program, args, { stdio: ['ignore', 'inherit', 'inherit'] })
}

/**
 * The key that signs the app. Android updates an app only with one signed by the same key, so it is kept, outside git.
 * It protects nothing else: without it the app has to be removed from the phone before a new version.
 */
function signingKey(): { store: string; password: string } {
  const [store, secret] = [join(tools, 'key/gacha-hub.p12'), join(tools, 'key/password.txt')]
  if (!existsSync(store)) {
    mkdirSync(join(tools, 'key'), { recursive: true })
    writeFileSync(secret, randomBytes(24).toString('hex'))
    run(
      java('keytool'),
      ...['-genkeypair', '-keystore', store, '-storetype', 'PKCS12', '-alias', 'gacha-hub'],
      ...['-keyalg', 'RSA', '-keysize', '4096', '-validity', '18000', '-dname', 'CN=Gacha Hub'],
      ...['-storepass:file', secret]
    )
  }
  return { store, password: secret }
}

if (!existsSync(platform)) throw new Error(`the Android SDK is not in ${tools}`)
rmSync(out, { recursive: true, force: true })
for (const dir of ['gen', 'classes', 'dex', 'assets/www'])
  mkdirSync(join(out, dir), { recursive: true })

const vite = join(app, 'node_modules/vite/bin/vite.js')
run(
  process.execPath,
  ...[vite, 'build', '-c', join(app, 'vite.phone.config.mts'), '--logLevel', 'warn'],
  ...['--outDir', join(out, 'assets/www')]
)

const { version } = JSON.parse(readFileSync(join(app, 'package.json'), 'utf8')) as {
  version: string
}
const aapt = join(buildTools, 'aapt2.exe')
run(aapt, 'compile', '--dir', join(source, 'res'), '-o', join(out, 'res.zip'))
run(
  aapt,
  ...['link', join(out, 'res.zip'), '-o', join(out, 'raw.apk'), '-I', platform],
  ...['--manifest', join(source, 'AndroidManifest.xml')],
  ...['--java', join(out, 'gen'), '--min-sdk-version', '29', '--target-sdk-version', '36'],
  // every build is newer than the one before
  ...['--version-code', String(Math.floor(Date.now() / 60_000)), '--version-name', version],
  ...(debug ? ['--debug-mode'] : [])
)

const sources = [join(source, 'java'), join(out, 'gen')].flatMap((dir) =>
  readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .filter((f) => f.endsWith('.java'))
    .map((f) => join(dir, f))
)
run(
  java('javac'),
  ...['--release', '17', '-Xlint:all,-options,-serial,-deprecation', '-Werror'],
  ...['-encoding', 'UTF-8', '-cp', platform, '-d', join(out, 'classes'), ...sources]
)
const classes = readdirSync(join(out, 'classes'), { recursive: true, encoding: 'utf8' })
  .filter((f) => f.endsWith('.class'))
  .map((f) => join(out, 'classes', f))
run(
  java('java'),
  ...['-cp', join(buildTools, 'lib/d8.jar'), 'com.android.tools.r8.D8', '--release'],
  ...['--lib', platform, '--min-api', '29', '--output', join(out, 'dex'), ...classes]
)
// not with aapt2 -A: on Windows it writes the folders with backslashes, and Android finds nothing in them
run(
  java('jar'),
  ...['-u', '-f', join(out, 'raw.apk'), '-M', '-C', join(out, 'dex'), 'classes.dex'],
  ...['-C', out, 'assets']
)
run(join(buildTools, 'zipalign.exe'), '-f', '4', join(out, 'raw.apk'), join(out, 'aligned.apk'))
const { store, password } = signingKey()
const apk = join(app, 'out', debug ? 'gacha-hub-debug.apk' : 'gacha-hub.apk')
run(
  java('java'),
  ...['-jar', join(buildTools, 'lib/apksigner.jar'), 'sign', '--ks', store],
  ...['--ks-pass', `file:${password}`, '--v4-signing-enabled', 'false', '--out', apk],
  join(out, 'aligned.apk')
)
rmSync(out, { recursive: true, force: true })
console.log(`made ${apk}`)
