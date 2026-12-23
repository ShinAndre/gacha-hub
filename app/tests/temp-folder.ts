import { mkdir, rm } from 'node:fs/promises'
import type { TestProject } from 'vitest/node'

/** Makes the temporary folder of the tests, and deletes it with whatever they left there. */
export default async function setup(project: TestProject): Promise<() => Promise<void>> {
  const temp = String(project.config.env.TEMP)
  await mkdir(temp, { recursive: true })
  return () => rm(temp, { recursive: true, force: true, maxRetries: 5 })
}
