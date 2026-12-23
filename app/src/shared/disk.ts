/** Part of the error of a file operation that never ends; the page recognises it to say what to do. */
export const DISK_STUCK = 'the disk is not answering'

export const isDiskStuck = (e: unknown): boolean => String(e).includes(DISK_STUCK)
