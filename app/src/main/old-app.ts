import { oldAppOpen } from './user-data'

/**
 * Before the first copy: with the earlier version open, what is changed there afterwards would be lost. `ask` is true
 * for "Try again"; the result is false when the user gives up.
 */
export async function askToCloseOldApp(
  userData: string,
  ask: () => Promise<boolean>
): Promise<boolean> {
  while (await oldAppOpen(userData)) if (!(await ask())) return false
  return true
}
