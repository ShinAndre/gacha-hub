import type { Build, Character } from '../../../shared/types'
import { parseGame8Build } from '../hsr/build-game8'
import { requireWholePage } from '../page-date'
import { parseDotggBuild } from './dotgg'
import {
  efTeamsUrl,
  parseCznBuild,
  parseEfBuild,
  parseEfTeams,
  parseSpBuild,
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

/** The teams of Endfield are on a page of their own. Without it the saved ones stay: the build is still good. */
async function efBuild(
  html: string,
  id: string,
  url: string,
  getText: (url: string) => Promise<string>,
  saved: Build | undefined
): Promise<Build> {
  const build = parseEfBuild(html, id, url)
  const teamsUrl = efTeamsUrl(html)
  if (!teamsUrl) return build
  let teams: Build['teams'] = []
  try {
    const page = await getText(teamsUrl)
    requireWholePage('Game8', page)
    teams = parseEfTeams(page)
  } catch (e) {
    console.error('teams page failed', e)
  }
  if (teams.length === 0) teams = build.teams.length ? build.teams : (saved?.teams ?? [])
  return { ...build, teams }
}

/** Build page of a character -> Build. Throws when it has none, NoBuildError when that is what the page says. */
export async function parseBuild(
  html: string,
  character: Character,
  url: string,
  getText: (url: string) => Promise<string>,
  saved?: Build
): Promise<Build> {
  const { id, name, game } = character
  switch (game) {
    case 'hsr':
      return hsrBuild(html, id, url)
    case 'zzz':
      return parseZzzBuild(html, id, url)
    case 'ak':
      return parseRhodesBuild(html, id, url)
    case 'ef':
      return efBuild(html, id, url, getText, saved)
    case 'bd2':
      return parseDotggBuild(html, id, url)
    case 'sp':
      return parseSpBuild(html, id, url)
    case 'czn':
      return parseCznBuild(html, id, url, name)
  }
}
