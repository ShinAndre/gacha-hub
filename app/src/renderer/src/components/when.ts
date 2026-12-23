/** "at 14:05", or "on 22/12/2026" when it was not today. */
export function updatedWhen(iso: string, now: string | Date = new Date()): string {
  const at = new Date(iso)
  return at.toDateString() === new Date(now).toDateString()
    ? `at ${at.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`
    : `on ${at.toLocaleDateString('en-GB')}`
}
