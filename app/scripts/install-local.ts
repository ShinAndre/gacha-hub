// Builds Gacha Hub and puts it in "Gacha Hub" beside this project's folders, with a shortcut on the desktop.
// --target="D:\Gacha Hub" for another place, or after the folder was moved.
// For tests: --shortcut-folder=, --old-data=, --built (uses the build that is there).
import { execSync } from 'node:child_process'
import { join } from 'node:path'
import { checkInstall, chooseTarget, createShortcut, EXE, install } from './install'

const args = process.argv.slice(2)
const option = (name: string): string | undefined =>
  args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3)

async function main(): Promise<void> {
  // "--target X" would otherwise install in the usual place
  const unknown = args.find((a) => !/^--(built$|(target|shortcut-folder|old-data)=)/.test(a))
  if (unknown)
    throw new Error(`"${unknown}" is not an option; the place is given as --target="..."`)
  const given = option('target')
  const target = await chooseTarget(join(__dirname, '../..'), given)
  const shortcutFolder = option('shortcut-folder')
  await checkInstall({ target, given: given !== undefined, shortcutFolder })
  if (!args.includes('--built'))
    execSync('npm run build:win', { cwd: join(__dirname, '..'), stdio: 'inherit' })
  await install({
    from: join(__dirname, '../dist/win-unpacked'),
    target,
    oldData: option('old-data') ?? process.env['APPDATA'] ?? ''
  })
  console.log(`Installed in ${target}`)
  console.log(`Shortcut: ${await createShortcut(join(target, 'app', EXE), shortcutFolder)}`)
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e)
  process.exitCode = 1
})
