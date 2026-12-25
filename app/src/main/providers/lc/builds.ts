import { BuildIndexSchema } from '../../../shared/schemas'
import { BUILD_SOURCES } from '../../../shared/sources'
import type { Build, Character } from '../../../shared/types'
import { fetchText } from '../../http'
import { fieldBuild, fieldVariant, NoBuildError } from '../builds/shared'
import { fetchRosterPages, gachaggUrl } from '../gachagg'
import { loadPage } from '../load-page'
import { requireWholePage } from '../page-date'
import { clean } from '../tier-label'
import type { Provider } from '../types'
import { identityNumber, LC_SLUG, parseLcCharacters } from './characters'

const SOURCE = BUILD_SOURCES.lc.label
const TIPS = 'https://limbus.eldritchtools.com/identities'
const TIERS = 'https://www.gacha.gg/limbus-company/tier-list'

/** Paragraphs of a page of gacha.gg that say what an identity does, and the groups it belongs to. */
export function parseIdentityWords(html: string): { does: string; traits: string[] } {
  const $ = loadPage(html)
  const title = $('h2').filter((_, h) => /^What .+ does$/.test(clean($(h).text())))
  const does = clean(title.first().parent().next().find('p').first().text())
  const traits = $('dt').filter((_, d) => clean($(d).text()) === 'Traits')
  return {
    does,
    traits: clean(traits.first().next('dd').text()).split(', ').filter(Boolean)
  }
}

/** Limbus Company Tools: "Usage Tips" and "Other Details", written by people. Empty when it has none. */
export function parseTips(html: string): { tips: string[]; details: string[] } {
  const $ = loadPage(html)
  // the drawings that stand for a word have it as their title; the others have it next to them
  $('img[title]').each((_, i) => {
    $(i).replaceWith($(i).attr('title') ?? '')
  })
  const under = (title: string): string[] => {
    const head = $('div').filter(
      (_, d) => $(d).children().length === 0 && clean($(d).text()) === title
    )
    const found: string[] = []
    for (let at = head.first().next(); at.length > 0; at = at.next()) {
      const box = at.clone()
      box.find('li').prepend(' • ')
      box.find('p').append(' ')
      const text = clean(box.text())
      if (!text.startsWith('•')) break
      found.push(clean(text.slice(1)))
    }
    return found
  }
  return { tips: under('Usage Tips'), details: under('Other Details') }
}

/** gacha.gg: for each keyword, the best identity of each sinner, the strongest first. */
export function parseKeywordTeams(html: string): { keyword: string; members: string[] }[] {
  const $ = loadPage(html)
  const title = $('h2').filter((_, h) => /^Best team for each/.test(clean($(h).text())))
  return title
    .first()
    .parent()
    .nextAll()
    .find('section')
    .toArray()
    .flatMap((s) => {
      const keyword = clean($(s).find('h3').first().text())
      const members = $(s)
        .find('li a[title]')
        .toArray()
        .map((a) => clean($(a).attr('title')).replace(/, [A-Z][+-]? tier$/, ''))
      return keyword && members.length > 0 ? [{ keyword, members }] : []
    })
}

async function optional<T>(what: string, read: () => Promise<T>): Promise<T | undefined> {
  try {
    return await read()
  } catch (e) {
    console.error(`${what} not read`, e)
    return undefined
  }
}

/** What an identity does at gacha.gg, how to use it at Limbus Company Tools, and the best team of its keyword. */
export async function lcBuild(
  html: string,
  character: Character,
  url: string,
  getText: (url: string) => Promise<string>,
  saved: Build | undefined
): Promise<Build> {
  const { does, traits } = parseIdentityWords(html)
  const number = identityNumber(character)
  const [advice, teams] = await Promise.all([
    number === undefined
      ? undefined
      : optional('usage tips', async () => {
          const page = await getText(`${TIPS}/${number}`)
          requireWholePage('Limbus Company Tools', page)
          return parseTips(page)
        }),
    optional('teams', async () => {
      const page = await getText(TIERS)
      requireWholePage('gacha.gg', page)
      return parseKeywordTeams(page)
    })
  ])
  const before = (label: string): string[] =>
    (saved?.variants ?? [])
      .flatMap((v) => v.fields ?? [])
      .filter((f) => f.label === label)
      .flatMap((f) => f.values)
  const own = teams?.filter(
    (t) => t.keyword === character.element || t.members.includes(character.name)
  )
  // the newest identities may have no words yet
  if (!does && !advice?.tips.length && !advice?.details.length && !own?.length)
    throw new NoBuildError(SOURCE)
  const told = Boolean(advice?.tips.length || advice?.details.length)
  return fieldBuild({
    // where the button goes
    source: told ? 'Limbus Company Tools' : 'gacha.gg',
    characterId: character.id,
    url: told ? `${TIPS}/${number}` : url,
    html,
    variants: [
      fieldVariant('How to use', [
        { label: 'Usage tips', values: advice?.tips ?? before('Usage tips') },
        { label: 'Good to know', values: advice?.details ?? before('Good to know') },
        { label: 'Traits', values: traits }
      ])
    ],
    teams:
      own?.map((t) => ({ name: `Best ${t.keyword} team`, members: t.members })) ??
      saved?.teams ??
      [],
    summary: does
  })
}

export const lcBuildIndex: Provider<Record<string, string>> = {
  id: BUILD_SOURCES.lc.index,
  game: 'lc',
  kind: 'build',
  label: `${SOURCE} (build index)`,
  sourceUrl: BUILD_SOURCES.lc.url,
  schema: BuildIndexSchema,
  // every identity has a page, at the address the roster gives
  fetch: async () =>
    Object.fromEntries(
      parseLcCharacters(await fetchRosterPages(LC_SLUG, fetchText)).map((c) => [
        c.name,
        `${gachaggUrl(LC_SLUG)}/${encodeURIComponent(c.id)}`
      ])
    )
}
