// Builds Gacha Hub and puts it in "Gacha Hub" beside this project's folders, with a shortcut on the desktop.
// For tests: --target=, --shortcut-folder=, --old-data=, --built (uses the build that is there).
import { execSync } from 'node:child_process'
import { join, resolve } from 'node:path'
import { createShortcut, EXE, install, refuseWhileRunning } from './install'

const option = (name: string): string | undefined =>
  process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3)

async function main(): Promise<void> {
  const target = resolve(option('target') ?? join(__dirname, '../../Gacha Hub'))
  await refuseWhileRunning(target)
  if (!process.argv.includes('--built'))
    execSync('npm run build:win', { cwd: join(__dirname, '..'), stdio: 'inherit' })
  await install({
    from: join(__dirname, '../dist/win-unpacked'),
    target,
    oldData: option('old-data') ?? process.env['APPDATA'] ?? ''
  })
  console.log(`Installed in ${target}`)
  console.log(
    `Shortcut: ${await createShortcut(join(target, 'app', EXE), option('shortcut-folder'))}`
  )
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e)
  process.exitCode = 1
})
