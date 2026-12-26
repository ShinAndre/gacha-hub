import { GAME_DATA } from '../../../shared/game-data'
import { characterFinder } from '../../../shared/names'
import type { Build, Character } from '../../../shared/types'
import { parseGame8Build } from '../hsr/build-game8'
import { fgoBuild } from '../fgo/builds'
import { lcBuild } from '../lc/builds'
import { opBuild } from '../op/builds'
import { requireWholePage } from '../page-date'
import {
  efTeamsUrl,
  parseCznBuild,
  parseEfBuild,
  parseEfTeams,
  parseSpBuild,
  parseWwBuild,
  parseZzzBuild
} from './game8'
import { parseRhodesBuild } from './rhodes'

function hsrBuild(html: string, id: string, url: string): Build {
  const build = parseGame8Build(html, id, url)
  // Partial layout drift must not overwrite a full cache.
  if (
    !build.variants.length ||
    build.variants.some((v) => !v.sets.length || !Object.keys(v.mainStats).length)
  )
    throw new Error('Game8 page has no complete build section (layout changed?)')
  return build
}

/** Most teams of Endfield are on a page of their own. Without it the saved ones stay: the build is still good. */
async function efBuild(
  html: string,
  id: string,
  url: string,
  isCharacter: (name: string) => boolean,
  getText: (url: string) => Promise<string>,
  saved: Build | undefined
): Promise<Build> {
  const build = parseEfBuild(html, id, url)
  const teamsUrl = build.teams.length ? undefined : efTeamsUrl(html, isCharacter)
  if (!teamsUrl) return build
  let teams: Build['teams'] = []
  try {
    const page = await getText(teamsUrl)
    requireWholePage('Game8', page)
    teams = parseEfTeams(page)
  } catch (e) {
    console.error('teams page failed', e)
  }
  return { ...build, teams: teams.length ? teams : (saved?.teams ?? []) }
}

/** Build page of a character -> Build, with the teams it is in. Throws when it has none, NoBuildError when that is what the page says. */
export async function parseBuild(
  html: string,
  character: Character,
  url: string,
  getText: (url: string) => Promise<string>,
  saved?: Build
): Promise<Build> {
  if (character.game === 'hsr') return hsrBuild(html, character.id, url)
  const find = characterFinder([character], GAME_DATA[character.game].aliases)
  const isCharacter = (name: string): boolean => !!find(name)
  if (character.game === 'lc') return lcBuild(html, character, url, getText, saved)
  if (character.game === 'fgo') return fgoBuild(html, character, url)
  if (character.game === 'op') return opBuild(html, character, getText)
  const build = await readPage(html, character, url, isCharacter, getText, saved)
  // a page may show the team of someone else as an example
  return { ...build, teams: build.teams.filter((t) => t.members.some(isCharacter)) }
}

async function readPage(
  html: string,
  { id, name, game }: Character,
  url: string,
  isCharacter: (name: string) => boolean,
  getText: (url: string) => Promise<string>,
  saved: Build | undefined
): Promise<Build> {
  switch (game) {
    case 'hsr':
      return hsrBuild(html, id, url)
    case 'zzz':
      return parseZzzBuild(html, id, url)
    case 'ak':
      return parseRhodesBuild(html, id, url)
    case 'ef':
      return efBuild(html, id, url, isCharacter, getText, saved)
    case 'sp':
      return parseSpBuild(html, id, url)
    case 'ww':
      return parseWwBuild(html, id, url)
    case 'czn':
      return parseCznBuild(html, id, url, name)
    default:
      throw new Error(`no build reader for ${game}`)
  }
}
