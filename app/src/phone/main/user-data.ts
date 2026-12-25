// In place of src/main/user-data.ts: on a phone there is no earlier version to take the data from.
import { GAMES } from '../../shared/games'

export const DATA_FILE = new RegExp(
  `^(${GAMES.map((g) => g.id).join('|')}|x-[a-z0-9-]+|youtube)\\..+\\.json$`
)
export class OldSettingsInUse extends Error {}
export const oldFolders = (): string[] => []
export const readOldSettings = async (): Promise<string | null> => null
export const forgetOldData = async (): Promise<void> => undefined
export const stopBringing = async (): Promise<void> => undefined
