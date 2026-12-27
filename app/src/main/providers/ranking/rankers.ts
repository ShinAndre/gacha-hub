import type { GameId } from '../../../shared/types'
import type { Scored } from './calculated'
import { rankAk } from './ak'
import { rankCzn } from './czn'
import { rankEf } from './ef'
import { rankFgo } from './fgo'
import { scoreHsr } from './hsr'
import { rankLc } from './lc'
import { rankOp } from './op'
import { rankWw } from './ww'
import { rankZzz } from './zzz'

/** From the texts of the files of a game to its characters with a score. */
export const RANKERS: Partial<Record<GameId, (texts: string[]) => Scored[]>> = {
  hsr: scoreHsr,
  fgo: rankFgo,
  ak: rankAk,
  op: rankOp,
  lc: rankLc,
  zzz: rankZzz,
  ww: rankWw,
  ef: rankEf,
  czn: rankCzn
}
