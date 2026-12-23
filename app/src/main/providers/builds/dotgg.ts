import type { AnyNode } from 'domhandler'
import type { Build, BuildVariant } from '../../../shared/types'
import { loadPage } from '../load-page'
import { clean, fieldBuild, fieldVariant, lines, section } from './shared'

export const DOTGG = 'dotGG'

/** The guides show equipment only as pictures: these have the name of the item as their file name. */
const GEAR = new Set([
  'Crown of Galaxy',
  'Demons Forbidden Book',
  'Dragon Scales Protection',
  'Fiend Guard',
  'Hellfire Robe',
  'Helm of Carnage',
  'Helm of Death',
  'Immortal Golden Armor',
  'Invulnerable Armor',
  'Prime Authority',
  'Promise of Harmony',
  'Radiant Wisdom',
  'Ring of Fury',
  'Venomous Touch',
  'Warmth of the Brazier'
])
const UNKNOWN = '?'

const fileOf = (src: string): string => src.split('/').pop() ?? ''

/** Guide of one character of Brown Dust 2: exclusive gear, bond potentials and one variant per "Build" title. */
export function parseDotggBuild(html: string, characterId: string, url: string): Build {
  const $ = loadPage(html)
  const building = section($, 2, /^Building /i)
  const all = $(building)
  const intro = all.toArray().findIndex((n) => $(n).is('h3'))
  const before = $(intro < 0 ? building : building.slice(0, intro))

  // "Revelatio / Exclusive Stat — 45 ATK% / Correct Main Stats — ATK + CDMG / remarks"
  const own = before
    .find('p')
    .addBack('p')
    .filter((_, p) => /Exclusive Stat/i.test($(p).text()))
  const ownPictures = new Set(
    before
      .find('img')
      .toArray()
      .map((i) => fileOf($(i).attr('src') ?? ''))
  )
  const exclusive = own.toArray().map((p) => {
    const c = $(p).clone()
    c.find('br').replaceWith('\u0001')
    const [name, ...rest] = c.text().split('\u0001').map(clean)
    const stat = (label: RegExp): string | undefined =>
      rest.find((l) => label.test(l))?.replace(/^[^—–-]*[—–-]\s*/, '')
    const [special, main] = [stat(/^Exclusive Stat/i), stat(/^Correct Main Stats/i)]
    const about = [special && `exclusive ${special}`, main && `main stats ${main}`].filter(Boolean)
    return about.length ? `${name} (${about.join(', ')})` : name
  })
  const exclusiveName = exclusive.length === 1 ? exclusive[0].replace(/ \(.*$/, '') : undefined

  const bonds = $(section($, 3, /^Bond Potential/i, building))
    .find('figure')
    .addBack('figure')
    .toArray()
    .flatMap((f) => {
      const rows = $(f)
        .find('tr')
        .toArray()
        .map((r) =>
          clean(
            $(r)
              .children('td')
              .toArray()
              .map((c) => $(c).text())
              .join(' ')
          )
        )
        .filter((r) => /\d/.test(r))
      const costume = clean($(f).children('figcaption').text()).replace(/^♦\s*/, '')
      return rows.length && costume ? [`${costume}: ${rows.join(', ')}`] : []
    })

  /** "A + B or C + D": pictures in the order of the page, joined by the signs between them. */
  const gear = (nodes: AnyNode[]): string[] => {
    const chains: string[][] = []
    let joined = ''
    for (const e of $(nodes).find('img, p').addBack('img, p').toArray()) {
      if ($(e).is('p')) {
        const sign = clean($(e).text())
        if (/^[+＋]$/.test(sign)) joined = ' + '
        else if (/^or$/i.test(sign)) joined = ' or '
        continue
      }
      const file = fileOf($(e).attr('src') ?? '')
      const words = file.replace(/(-\d+)?\.\w+$/, '').replace(/-/g, ' ')
      const name =
        exclusiveName && ownPictures.has(file) ? exclusiveName : GEAR.has(words) ? words : UNKNOWN
      const last = chains.at(-1)
      if (joined && last) last.push(joined, name)
      else chains.push([name])
      joined = ''
    }
    // some guides show the same pieces again for another spread of substats
    const all = [...new Set(chains.map((c) => c.join('')))]
    const named = all.filter((c) => !c.includes(UNKNOWN))
    const unnamed = chains.filter((c) => c.includes(UNKNOWN)).length
    return unnamed
      ? [...named, `${unnamed} more shown only as ${unnamed > 1 ? 'pictures' : 'a picture'} there`]
      : named
  }

  const variants: BuildVariant[] = []
  const titles = all.filter('h3').filter((_, h) => /\bBuild\b/i.test($(h).text()))
  titles.each((_, h) => {
    const nodes = $(h).nextUntil('h2, h3').toArray()
    const title = clean($(h).text())
    const substats = $(nodes)
      .find('p')
      .addBack('p')
      .toArray()
      .flatMap((p) => lines($, $(p)))
      .flatMap((l) => /^[^—]*Substat[^—]*—\s*(.+)$/i.exec(l)?.[1] ?? [])
    const found = gear(nodes)
    // only pictures without a name: nothing to say about the equipment
    const named = found.some((g) => !/shown only as/.test(g))
    variants.push(
      fieldVariant(
        /\[(.+)\]/.exec(title)?.[1] ?? (clean(title.replace(/\bBuild\b/i, '')) || 'Build'),
        [
          { label: 'Equipment', values: named ? found : [] },
          { label: 'Substats', values: substats }
        ]
      )
    )
  })
  const shared = [
    { label: 'Exclusive gear', values: exclusive },
    { label: 'Bond potential', values: bonds }
  ]
  return fieldBuild({
    source: DOTGG,
    characterId,
    url,
    html,
    variants: variants.some((v) => v.fields?.length) ? variants : [fieldVariant('Build', shared)],
    fields: variants.some((v) => v.fields?.length) ? shared : [],
    summary: before
      .filter('p')
      .toArray()
      .map((p) => clean($(p).text()))
      .filter((t) => t && !/Exclusive Stat|^Engraving|^Awakening/i.test(t))
      .join(' ')
  })
}

/** "All character guides" -> { slug: page }. The slug is the name of the character. */
export function parseDotggIndex(html: string): Record<string, string> {
  const $ = loadPage(html)
  const out: Record<string, string> = {}
  $('a[href*="/character-guide-"]').each((_, a) => {
    const url = $(a).attr('href') ?? ''
    const slug = /^https:\/\/dotgg\.gg\/brown-dust-2\/character-guide-([\w-]+)\/$/.exec(url)?.[1]
    if (slug) out[slug] ??= url
  })
  return out
}
