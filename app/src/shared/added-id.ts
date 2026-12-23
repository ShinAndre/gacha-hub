import type { AddedGameId } from './types'

const ID = /^x-[a-z0-9]+(?:-[a-z0-9]+)*$/

/** Also what keeps the id safe in the name of a file and in an address. */
export const isAddedId = (id: unknown): id is AddedGameId => typeof id === 'string' && ID.test(id)

/** Address of an added game on gacha.gg. */
export const slugOf = (id: AddedGameId): string => id.slice(2)
