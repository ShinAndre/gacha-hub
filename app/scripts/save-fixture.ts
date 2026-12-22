// Development: npx tsx scripts/save-fixture.ts <url> <path relative to fixtures/>
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fetchText } from '../src/main/http'

async function main(): Promise<void> {
  const [url, rel] = process.argv.slice(2)
  if (!url || !rel) {
    console.error('usage: npx tsx scripts/save-fixture.ts <url> <path>')
    process.exit(1)
  }
  const root = resolve(__dirname, '..', 'fixtures')
  const target = resolve(join(root, rel))
  if (!target.startsWith(root)) throw new Error('path outside fixtures/')
  await mkdir(dirname(target), { recursive: true })
  await writeFile(target, await fetchText(url), 'utf8')
  console.log(`saved ${target}`)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
