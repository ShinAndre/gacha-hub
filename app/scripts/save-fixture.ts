// Sviluppo: npx tsx scripts/save-fixture.ts <url> <percorso relativo a fixtures/>
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fetchText } from '../src/main/http'

async function main(): Promise<void> {
  const [url, rel] = process.argv.slice(2)
  if (!url || !rel) {
    console.error('uso: npx tsx scripts/save-fixture.ts <url> <percorso>')
    process.exit(1)
  }
  const root = resolve(__dirname, '..', 'fixtures')
  const target = resolve(join(root, rel))
  if (!target.startsWith(root)) throw new Error('percorso fuori da fixtures/')
  await mkdir(dirname(target), { recursive: true })
  await writeFile(target, await fetchText(url), 'utf8')
  console.log(`salvato ${target}`)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
